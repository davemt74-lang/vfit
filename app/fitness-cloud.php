<?php
declare(strict_types=1);
if (!defined('FITNESS_API')) { http_response_code(404); exit; }

// This adapter owns the private filesystem. No browser request supplies a
// path, a storage endpoint, an account directory, or a public download URL.
final class FitnessRecordingVault {
    public const CHUNK = 524288;
    public const MOTION = 62 * 1048576;
    public const CLIP = 256 * 1048576;
    public const TTL = 12 * 3600;
    private string $home;
    private string $scope;
    private $lock;
    private int $quota;

    public function __construct(string $account) {
        $this->scope = hash('sha256', 'fitness-vault-v1|' . $account);
        $this->home = fit_dir() . '/recordings/' . $this->scope;
        $mb = (int)getenv('FITNESS_QUOTA_MB');
        $this->quota = ($mb > 0 ? min($mb, 102400) : 1024) * 1048576;
        if (!is_dir($this->home) && !@mkdir($this->home, 0700, true) && !is_dir($this->home)) {
            fit_fail(503, 'Account storage is unavailable.');
        }
        $this->lock = @fopen($this->home . '/account.lock', 'c');
        if (!$this->lock || !flock($this->lock, LOCK_EX)) fit_fail(503, 'Account storage is busy.');
    }

    private static function valid($id): bool {
        return is_string($id) && preg_match('/\A[0-9a-f]{32}\z/D', $id) === 1;
    }

    // Each chunk is sealed independently for bounded memory on shared hosts.
    // Bind ciphertext to its account, backup and position before writing.
    private function write(string $id, string $name, string $bytes): void {
        $dir = $this->home . '/' . $id . '/';
        $box = fit_seal('recordings:1:' . $this->scope . ':' . $id . ':' . $name . ':' . $bytes);
        $tmp = $dir . 'pending';
        if (@file_put_contents($tmp, $box) !== strlen($box) || !@rename($tmp, $dir . $name)) {
            @unlink($tmp);
            fit_fail(507, 'Account storage is full or unavailable. The local copy is unchanged.');
        }
    }

    private function read(string $id, string $name): string {
        $context = 'recordings:1:' . $this->scope . ':' . $id . ':' . $name . ':';
        $box = @file_get_contents($this->home . '/' . $id . '/' . $name);
        if ($box === false) fit_fail(409, 'The transfer is incomplete. Please retry.');
        try { $value = fit_open($box); }
        catch (Throwable $e) { fit_fail(409, 'The saved recording could not be verified.'); }
        if (!str_starts_with($value, $context)) fit_fail(409, 'The saved recording could not be verified.');
        return substr($value, strlen($context));
    }

    private function manifest(string $id): array {
        $row = json_decode($this->read($id, 'manifest'), true, 12, JSON_THROW_ON_ERROR);
        if (($row['version'] ?? null) !== 1 || ($row['id'] ?? null) !== $id) {
            fit_fail(409, 'Unsupported recording version.');
        }
        return $row;
    }

    private function find($id, bool $complete): array {
        if (!self::valid($id) || !is_file($this->home . '/' . $id . '/manifest')) {
            fit_fail(404, 'Recording not found.');
        }
        $row = $this->manifest($id);
        if (!empty($row['example']) || (bool)$row['ready'] !== $complete) fit_fail(409, 'The recording has changed. Refresh and try again.');
        return $row;
    }

    private function erase(string $id): void {
        $dir = $this->home . '/' . $id;
        foreach (scandir($dir) as $name) {
            if ($name === '.' || $name === '..' || $name === 'manifest') continue;
            if (!@unlink($dir . '/' . $name)) fit_fail(503, 'Could not remove this recording. Please retry.');
        }
        if (is_file($dir . '/manifest') && !@unlink($dir . '/manifest')) {
            fit_fail(503, 'Could not remove this recording. Please retry.');
        }
        @rmdir($dir);
    }

    private function inventory(): array {
        $used = $reserved = $pending = 0;
        $items = $unfinished = $examples = [];
        foreach (scandir($this->home) as $id) {
            if (!self::valid($id)) continue;
            $dir = $this->home . '/' . $id;
            if (is_link($dir) || !is_dir($dir)) continue;
            if (!is_file($dir . '/manifest')) { $this->erase($id); continue; }
            $row = $this->manifest($id);
            if (!$row['ready']) {
                if (filemtime($dir . '/manifest') < time() - self::TTL) { $this->erase($id); continue; }
                $reserved += $row['bytes'];
                $pending++;
                $unfinished[] = array_intersect_key($row, array_flip(['id','name','bytes','created']));
                continue;
            }
            $used += $row['bytes'];
            if (!empty($row['example'])) {
                $examples[] = $row;
                continue;
            }
            $items[] = array_intersect_key($row, array_flip(['id','name','created','bytes','clips','steps']));
        }
        usort($items, static fn($a,$b) => $b['created'] <=> $a['created']);
        return compact('items','used','reserved','pending','unfinished','examples') + ['quota' => $this->quota];
    }

    public function index(): never {
        $rows = $this->inventory();
        unset($rows['examples']);
        fit_ok($rows);
    }


    // One reviewed repetition per immutable record. The scope lock makes
    // duplicate checking and publication atomic across devices. Numbers
    // are fixed-point so browsers and PHP hash exactly the same motion.
    public function examples(string $action, array $input): never {
        if ($action==='cloud-examples') {
            $space=$this->inventory();
            fit_ok(['entries'=>$space['examples'],'used'=>$space['used'],'quota'=>$this->quota]);
        }
        if ($action!=='cloud-example-put') {
            $id=$input['id']??null;
            if (!self::valid($id)||!is_file($this->home.'/'.$id.'/manifest')) fit_fail(404,'Example not found.');
            $row=$this->manifest($id);
            if (empty($row['example'])) fit_fail(404,'Example not found.');
            if ($action==='cloud-example-delete') {
                if (($input['confirm']??null)!==true) fit_fail(422,'Confirm removal.');
                $this->erase($id);fit_ok();
            }
            fit_ok(['entry'=>$row,'frames'=>json_decode($this->read($id,'motion'),true,6,JSON_THROW_ON_ERROR)]);
        }
        $label=$input['label']??null;
        $station=$input['station']??null;
        $source=$input['source']??null;
        $frames=$input['frames']??null;
        $width=match($station){'chair'=>10,'frame'=>8,'free'=>46,default=>0};
        if (array_diff(array_keys($input),['label','station','frames','source','approved','account'])||
            ($input['approved']??null)!==true||!$width||!is_string($label)||trim($label)!==$label||
            !preg_match('/\A(?![-+=@])[^\x00-\x1f\x7f]{1,40}\z/uD',$label)||strtolower($label)==='unclassified'||
            !in_array($source,['camera','video','guide'],true)||!is_array($frames)||!array_is_list($frames)||
            count($frames)<5||count($frames)>81) fit_fail(422,'Choose one labeled, approved example.');
        $last=-1;
        foreach ($frames as $frame) {
            if (!is_array($frame)||!array_is_list($frame)||count($frame)!==$width) fit_fail(422,'Invalid training frame.');
            foreach ($frame as $i=>$v) {
                $limit=$i===0?10000000:($width===46?1045000:match($i){6=>35000000,7=>10000000,8,9=>1000000,default=>4000000});
                if (!is_int($v)||$v<-$limit||$v>$limit||($width===10&&$i>=8&&$v<0)) fit_fail(422,'Invalid training angle.');
            }
            $t=$frame[0];
            if (($last<0&&$t!==0)||$t<=$last||$t-$last>($width===46?401000:602000)) fit_fail(422,'Invalid example timing.');
            $last=$t;
            if ($width===46) {
                for ($j=1;$j<46;$j+=3) {
                    $len=sqrt($frame[$j]**2+$frame[$j+1]**2+$frame[$j+2]**2);
                    if (abs($len-1000000)>=45000) fit_fail(422,'Invalid pose direction.');
                }
            }
        }
        if ($last<500000) fit_fail(422,'Choose a longer recording.');
        $digest=hash('sha256',json_encode([$station,$frames],JSON_THROW_ON_ERROR));
        $motion=json_encode($frames,JSON_THROW_ON_ERROR);
        $bytes=strlen($motion);
        $space=$this->inventory();
        foreach ($space['examples'] as $previous) {
            if ($previous['digest']!==$digest) continue;
            if ($previous['label']!==$label) fit_fail(409,'This movement has another label in your account. Neither label was replaced.');
            fit_ok(['id'=>$previous['id'],'added'=>false]);
        }
        if (count($space['examples'])>=512||$bytes+$space['used']+$space['reserved']>$this->quota)
            fit_fail(409,'Account storage full. Remove an older example or backup.');
        $id=bin2hex(random_bytes(16));
        if (!@mkdir($this->home.'/'.$id,0700)) fit_fail(503,'Account storage is unavailable.');
        $row=compact('id','digest','label','station','source','bytes')+[
            'version'=>1,'example'=>true,'ready'=>true,'duration'=>$last/1000000,'created'=>(int)round(microtime(true)*1000)
        ];
        $this->write($id,'motion',$motion);
        $this->write($id,'manifest',json_encode($row,JSON_THROW_ON_ERROR));
        fit_ok(['id'=>$id,'added'=>true]);
    }

    public function begin(array $request): never {
        $name = $request['name'] ?? null;
        $steps = $request['steps'] ?? null;
        $files = $request['files'] ?? null;
        if (($request['version'] ?? null) !== 1 || !is_string($name) || trim($name) === '' ||
            !preg_match('/\A[^\x00-\x1f\x7f]{1,64}\z/uD', $name) || !is_int($steps) || $steps < 0 || $steps > 1000 ||
            !is_array($files) || !array_is_list($files) || !count($files) || count($files) > 129) {
            fit_fail(422, 'Choose a valid Fitness routine.');
        }
        $entries = [];
        $bytes = 0;
        foreach ($files as $i => $spec) {
            $size = $spec['bytes'] ?? null;
            $type = $spec['type'] ?? null;
            $types = $i === 0 ? ['application/json'] : ['video/webm','video/mp4','video/quicktime'];
            if (!is_int($size) || $size < ($i ? 12 : 81) || $size > ($i ? self::CLIP : self::MOTION) ||
                !in_array($type, $types, true)) {
                fit_fail(422, 'Check the file size and format. Supported videos are WebM, MP4 and MOV up to 256 MiB each.');
            }
            $entries[] = ['bytes' => $size, 'type' => $type, 'offset' => 0];
            $bytes += $size;
        }
        $space = $this->inventory();
        if ($space['pending'] >= 6 || count($space['items']) + $space['pending'] >= 512 ||
            $bytes + $space['used'] + $space['reserved'] > $this->quota) {
            fit_fail(409, 'Insufficient account space. Remove an old backup or save motion alone.');
        }
        $free = @disk_free_space($this->home);
        if ($free !== false && $free < $bytes * 1.4 + 1048576) fit_fail(507, 'The storage server has insufficient space.');
        $id = bin2hex(random_bytes(16));
        if (!@mkdir($this->home . '/' . $id, 0700)) fit_fail(503, 'Account storage is unavailable.');
        $row = [
            'version'=>1, 'id'=>$id, 'ready'=>false, 'name'=>$name, 'created'=>(int)round(microtime(true)*1000),
            'steps'=>$steps, 'bytes'=>$bytes, 'clips'=>count($entries)-1, 'files'=>$entries
        ];
        $this->write($id, 'manifest', json_encode($row, JSON_THROW_ON_ERROR));
        fit_ok(['upload' => $id, 'chunk' => self::CHUNK]);
    }

    private static function position($part, $offset, array $files): array {
        $part = filter_var($part, FILTER_VALIDATE_INT);
        $offset = filter_var($offset, FILTER_VALIDATE_INT);
        if ($part === false || $offset === false || !isset($files[$part]) || $offset < 0 ||
            $offset >= $files[$part]['bytes'] || $offset % self::CHUNK !== 0) {
            fit_fail(422, 'Invalid transfer position.');
        }
        return [$part, $offset, min(self::CHUNK, $files[$part]['bytes'] - $offset), 'block-' . $part . '-' . $offset];
    }

    public function upload(array $query): never {
        $row = $this->find($query['upload'] ?? null, false);
        $id = $row['id'];
        [$part, $offset, $length, $key] = self::position($query['file'] ?? null, $query['offset'] ?? null, $row['files']);
        $next = $row['files'][$part]['offset'];
        if ($offset > $next) fit_fail(409, 'Resume from the previous transfer position.');
        $chunk = file_get_contents('php://input', false, null, 0, self::CHUNK + 1);
        if (!is_string($chunk) || strlen($chunk) !== $length) fit_fail(422, 'The transfer arrived incomplete.');
        if ($offset === 0) {
            $valid = match ($row['files'][$part]['type']) {
                'application/json' => str_starts_with($chunk, '{"format":"vp3-fitness-routines","version":1,"routines":[{'),
                'video/webm' => str_starts_with($chunk, "\x1a\x45\xdf\xa3"),
                'video/mp4','video/quicktime' => in_array(substr($chunk, 4, 4), ['ftyp','moov','mdat','wide','free'], true),
                default => false
            };
            if (!$valid) fit_fail(422, 'Unrecognized source. Back up motion alone or use a compatible video.');
        }
        if ($part === 0 && $offset + $length === $row['files'][$part]['bytes']) {
            $tail = $length < 3 ? substr($this->read($id, 'block-0-' . ($offset-self::CHUNK)), -3) . $chunk : $chunk;
            if (!str_ends_with($tail, '}]}')) fit_fail(422, 'Invalid Fitness routine data.');
        }
        if ($offset < $next) {
            if ($this->read($id, $key) !== $chunk) fit_fail(409, 'The source changed during upload.');
        } else {
            $this->write($id, $key, $chunk);
            $row['files'][$part]['offset'] += $length;
            $this->write($id, 'manifest', json_encode($row, JSON_THROW_ON_ERROR));
        }
        fit_ok(['offset' => $offset + $length]);
    }

    public function finish($id): never {
        if (!self::valid($id) || !is_file($this->home . '/' . $id . '/manifest')) fit_fail(404, 'Recording not found.');
        $row = $this->manifest($id);
        if (!empty($row['example'])) fit_fail(404, 'Recording not found.');
        if (!$row['ready']) {
            foreach ($row['files'] as $file) {
                if ($file['offset'] !== $file['bytes']) fit_fail(409, 'Finish transferring all files before saving.');
            }
            $row['ready'] = true;
            $this->write($id, 'manifest', json_encode($row, JSON_THROW_ON_ERROR));
        }
        fit_ok(['id' => $id]);
    }

    public function details($id): never {
        $row = $this->find($id, true);
        fit_ok(['version'=>1, 'chunk'=>self::CHUNK, 'files'=>$row['files']]);
    }

    public function download(array $request): never {
        $row = $this->find($request['id'] ?? null, true);
        [, , $length, $key] = self::position($request['file'] ?? null, $request['offset'] ?? null, $row['files']);
        $chunk = $this->read($row['id'], $key);
        if (strlen($chunk) !== $length) fit_fail(409, 'The saved recording is incomplete.');
        header('Content-Type: application/octet-stream');
        header('Content-Disposition: attachment; filename="fitness-block.bin"');
        header('X-Content-Type-Options: nosniff');
        header('Cache-Control: private, no-store');
        header('Content-Length: ' . $length);
        echo $chunk;
        exit;
    }

    public function remove($id, bool $committed): never {
        $row = $this->find($id, $committed);
        $this->erase($row['id']);
        fit_ok();
    }
}

function fitness_cloud(string $action, array $data): never {
    $user = fit_user();
    $account = $action === 'cloud-chunk' ? ($_GET['account'] ?? null) : ($data['account'] ?? null);
    if ($account !== $user['id'] && !($action === 'cloud-list' && $account === null)) {
        fit_fail(409, 'The signed-in account changed. Reload Fitness.');
    }
    if (str_starts_with($action,'cloud-example') && !in_array('training',$user['allowedModes'],true)) {
        fit_fail(403, 'Training access required.');
    }
    $vault = new FitnessRecordingVault($user['id']);
    $id = $data['id'] ?? null;
    match ($action) {
        'cloud-list' => $vault->index(),
        'cloud-examples', 'cloud-example-get', 'cloud-example-put', 'cloud-example-delete' => $vault->examples($action,$data),
        'cloud-init' => $vault->begin($data),
        'cloud-chunk' => $vault->upload($_GET),
        'cloud-finish' => $vault->finish($id),
        'cloud-download' => $vault->download($data),
        'cloud-files' => $vault->details($id),
        'cloud-cancel' => $vault->remove($id, false),
        'cloud-delete' => $vault->remove($id, true),
        default => fit_fail(404, 'Unknown storage action.')
    };
}
