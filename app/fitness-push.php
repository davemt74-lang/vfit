<?php
declare(strict_types=1);
if (!defined('FITNESS_API')) { http_response_code(404); exit; }

// Web Push carries no payload. The worker displays one fixed, generic reminder.
// Subscription URLs and schedules stay sealed in Fitness. We never request a
// member's p256dh/auth keys, save a device name or pass a diary to a provider.
function fit_push_provider(mixed $endpoint): ?string
{
    if (!is_string($endpoint) || strlen($endpoint)>2048 ||
        !preg_match('~^https://(fcm\.googleapis\.com/(?:fcm/send|wp)/|updates\.push\.services\.mozilla\.com/wpush/(?:v[0-9]+/)?|[a-z0-9-]{1,63}\.push\.apple\.com/)[a-zA-Z0-9_:+-]{16,}={0,2}$~D',$endpoint)) return null;
    return 'https://'.parse_url($endpoint,PHP_URL_HOST);
}

function fit_push_ready(): bool
{
    foreach (['openssl_pkey_new','openssl_pkey_export','openssl_pkey_get_private','openssl_pkey_get_details',
        'openssl_sign','openssl_get_curve_names','curl_version','curl_init','curl_setopt_array','curl_exec','curl_getinfo'] as $f) {
        if (!function_exists($f)) return false;
    }
    return defined('OPENSSL_KEYTYPE_EC') && in_array('prime256v1',openssl_get_curve_names()?:[],true)
        && in_array('https',curl_version()['protocols']??[],true);
}

function fit_push_b64(string $data): string
{
    return rtrim(strtr(base64_encode($data),'+/','-_'),'=');
}

// The EC key belongs to this installation, independently of the VP3 connection.
// RFC 8292 uses the uncompressed P-256 public key. OpenSSL owns key generation
// and signing. Only the public key and a VAPID JWT ever leave the server.
function fit_push_identity(): array
{
    static $identity;
    if (isset($identity)) return $identity;
    $path=fit_dir().'/push-vapid.box';
    $lock=fit_install_lock();
    try {
        clearstatcache(true,$path);
        if (is_link($path)) throw new RuntimeException('Invalid key path.');
        if (is_file($path)) {
            $plain=fit_open((string)file_get_contents($path));
            if (!str_starts_with($plain,"vapid1\n")) throw new RuntimeException('Invalid signing key.');
            $key=openssl_pkey_get_private(substr($plain,7));
        } else {
            $key=openssl_pkey_new(['private_key_type'=>OPENSSL_KEYTYPE_EC,'curve_name'=>'prime256v1']);
            if (!$key || !openssl_pkey_export($key,$pem)) throw new RuntimeException('Signing unavailable.');
            fit_push_write($path,fit_seal("vapid1\n".$pem));
        }
        $ec=$key?(openssl_pkey_get_details($key)['ec']??[]):[];
        if (($ec['curve_name']??'')!=='prime256v1' || !isset($ec['x'],$ec['y'])) throw new RuntimeException('Invalid signing key.');
        $point="\x04".str_pad($ec['x'],32,"\0",STR_PAD_LEFT).str_pad($ec['y'],32,"\0",STR_PAD_LEFT);
        return $identity=['key'=>$key,'public'=>fit_push_b64($point)];
    } finally { fclose($lock); }
}

function fit_push_write(string $path,string $value): void
{
    $temp=$path.'.'.bin2hex(random_bytes(10));
    if (file_put_contents($temp,$value)!==strlen($value) || !rename($temp,$path)) {
        @unlink($temp);
        throw new RuntimeException('Reminder storage not writable.');
    }
}

// Convert the two DER INTEGERs emitted by OpenSSL into RFC 7518's fixed-width
// ES256 representation. This only processes the local signer's own output.
function fit_push_signature(string $der): string
{
    $n=strlen($der);
    if ($n<8 || $n>72 || $der[0]!=="\x30" || ord($der[1])!==$n-2) throw new RuntimeException('Signing failed.');
    $i=2; $raw='';
    for ($j=0;$j<2;$j++) {
        if ($i+2>$n || $der[$i++]!=="\x02") throw new RuntimeException('Signing failed.');
        $length=ord($der[$i++]);
        if ($length<1 || $length>33 || $i+$length>$n) throw new RuntimeException('Signing failed.');
        $component=ltrim(substr($der,$i,$length),"\0");
        if ($component==='' || strlen($component)>32) throw new RuntimeException('Signing failed.');
        $raw.=str_pad($component,32,"\0",STR_PAD_LEFT);
        $i+=$length;
    }
    if ($i!==$n) throw new RuntimeException('Signing failed.');
    return $raw;
}

function fit_push_authorization(string $endpoint,int $now): string
{
    $aud=fit_push_provider($endpoint);
    if (!$aud) throw new RuntimeException('Unsupported provider.');
    $id=fit_push_identity();
    // Reuse the same token for an origin across cron and HTTP workers for
    // one hour, even for a test immediately after a scheduled reminder.
    $path=fit_dir().'/push-tokens.box';
    $lock=fit_install_lock();
    try {
        $tokens=[];
        if (is_link($path)) throw new RuntimeException('Invalid token cache.');
        if (is_file($path)) {
            $tokens=json_decode(fit_open((string)file_get_contents($path)),true,6,JSON_THROW_ON_ERROR);
            if (($tokens['key']??null)!==$id['public']) $tokens=[];
        }
        $tokens['key']=$id['public'];
        $tokens['entries']=array_filter($tokens['entries']??[],static fn($t)=>$t['start']<=$now && $t['start']+3600>$now);
        if (!isset($tokens['entries'][$aud])) {
            if (count($tokens['entries'])>=64) throw new RuntimeException('Provider limit reached.');
            $claims=['aud'=>$aud,'exp'=>$now+7200,'sub'=>FIT_ORIGIN.'/'];
            $message=fit_push_b64('{"typ":"JWT","alg":"ES256"}').'.'.fit_push_b64(json_encode($claims,JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR));
            if (!openssl_sign($message,$der,$id['key'],OPENSSL_ALGO_SHA256)) throw new RuntimeException('Signing failed.');
            $tokens['entries'][$aud]=['start'=>$now,'jwt'=>$message.'.'.fit_push_b64(fit_push_signature($der))];
            fit_push_write($path,fit_seal(json_encode($tokens,JSON_THROW_ON_ERROR)));
        }
        return 'Authorization: vapid t='.$tokens['entries'][$aud]['jwt'].', k='.$id['public'];
    } finally { fclose($lock); }
}

// Only canonical, vendor-owned HTTPS endpoints pass fit_push_provider().
// Disable redirects and never put provider error bodies or push URLs in logs.
function fit_push_send(string $endpoint): int
{
    $auth=fit_push_authorization($endpoint,time());
    $ch=curl_init($endpoint);
    if (!$ch || !curl_setopt_array($ch,[
        CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_FOLLOWLOCATION=>false,CURLOPT_MAXREDIRS=>0,
        CURLOPT_SSL_VERIFYPEER=>true,CURLOPT_SSL_VERIFYHOST=>2,CURLOPT_CONNECTTIMEOUT=>3,CURLOPT_TIMEOUT=>7,
        CURLOPT_POST=>true,CURLOPT_POSTFIELDS=>'',CURLOPT_HTTPHEADER=>[$auth,'TTL: 300','Content-Length: 0','Content-Type:','Expect:'],
        CURLOPT_WRITEFUNCTION=>static fn($handle,$body)=>strlen($body),
    ])) return 0;
    return curl_exec($ch)===false?0:(int)curl_getinfo($ch,CURLINFO_HTTP_CODE);
}

function fit_push_table(bool $create=false): bool
{
    $db=fit_db();
    $my=fit_mysql();
    $exists=$my?in_array('fit_push_devices',$db->query("SHOW TABLES LIKE 'fit_push_devices'")->fetchAll(PDO::FETCH_COLUMN),true):
        (bool)fit_row("SELECT 1 FROM sqlite_master WHERE type='table' AND name='fit_push_devices'");
    if ($exists || !$create) return $exists;
    $member=$my?'CHAR(32) CHARACTER SET ascii COLLATE ascii_bin':'TEXT';
    $engine=$my?' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci':'';
    $index=$my?'KEY fit_push_due (due),':'';
    try {
        $db->exec("CREATE TABLE IF NOT EXISTS fit_push_devices (
            device CHAR(64) PRIMARY KEY, owner $member NOT NULL, account_version BIGINT NOT NULL,
            revision CHAR(32) NOT NULL, content TEXT NOT NULL, due BIGINT NOT NULL,
            last_sent BIGINT NOT NULL DEFAULT 0, $index
            FOREIGN KEY(owner) REFERENCES fit_users(id) ON DELETE CASCADE)$engine");
    } catch (PDOException $error) {
        fit_fail(503,'Reminders need CREATE and REFERENCES on the Fitness database for first use.');
    }
    return true;
}

function fit_push_id(string $endpoint): string
{
    return hash('sha256',$endpoint);
}

function fit_push_logout(mixed $endpoint=null): void
{
    $owner=$_SESSION['uid']??'';
    $device=fit_push_provider($endpoint)?fit_push_id($endpoint):($_SESSION['pushDevice']??'');
    if ($owner!=='' && $device!=='' && fit_push_table()) {
        fit_db()->prepare('DELETE FROM fit_push_devices WHERE owner=? AND device=?')->execute([$owner,$device]);
    }
    unset($_SESSION['pushDevice']);
}

// A daily reminder follows the member's local clock. Recalculate every day
// rather than adding 86,400 seconds across DST. Never repeat on a clock fold.
function fit_push_due(string $time,string $zone,int $now,int $last): int
{
    $tz=new DateTimeZone($zone);
    $local=(new DateTimeImmutable('@'.$now))->setTimezone($tz);
    [$hour,$minute]=array_map('intval',explode(':',$time));
    $target=$local->setTime($hour,$minute);
    if ($target->getTimestamp()<=$now || ($last && (new DateTimeImmutable('@'.$last))->setTimezone($tz)->format('Y-m-d')===$local->format('Y-m-d'))) {
        $target=$local->modify('+1 day')->setTime($hour,$minute);
    }
    return $target->getTimestamp();
}

function fit_push_open(array $row): array
{
    $data=json_decode(fit_open($row['content']),true,5,JSON_THROW_ON_ERROR);
    if (($data['owner']??null)!==$row['owner'] || !fit_push_provider($data['endpoint']??null) ||
        !hash_equals($row['device'],fit_push_id($data['endpoint']))) throw new RuntimeException('Invalid reminder.');
    return $data;
}

function fit_push_register(string $owner,int $version,string $endpoint,string $time,string $zone,string $key): void
{
    require_once __DIR__.'/fitness-schedule.php';
    $zone=fit_schedule_zone($zone);
    if (!preg_match('/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/D',$time)) {
        fit_fail(422,'Choose a valid reminder time.');
    }
    fit_rate_limit('push-register',20,900,$owner);
    fit_push_table(true);
    $device=fit_push_id($endpoint);
    $box=fit_seal(json_encode(compact('owner','endpoint','time','zone','key'),JSON_THROW_ON_ERROR));
    $db=fit_db();
    $db->beginTransaction();
    try {
        if (!fit_mysql()) $db->prepare('UPDATE fit_users SET version=version WHERE id=?')->execute([$owner]);
        $active=fit_row('SELECT id FROM fit_users WHERE id=? AND version=? AND disabled=0'.(fit_mysql()?' FOR UPDATE':''),[$owner,$version]);
        if (!$active || !fit_pwa_public()['notifications']) {
            $db->rollBack();
            fit_fail(403,'Reminders are disabled.');
        }
        $current=fit_row('SELECT * FROM fit_push_devices WHERE device=?'.(fit_mysql()?' FOR UPDATE':''),[$device]);
        if ($current && $current['owner']!==$owner) {
            $db->rollBack();
            fit_fail(409,'This device has another subscription. Remove the old subscription first.');
        }
        $revision=bin2hex(random_bytes(16));
        $due=fit_push_due($time,$zone,time(),(int)($current['last_sent']??0));
        if ($current) {
            $db->prepare('UPDATE fit_push_devices SET revision=?,content=?,account_version=?,due=? WHERE device=? AND owner=?')
                ->execute([$revision,$box,$version,$due,$device,$owner]);
        } else {
            if ((int)fit_row('SELECT COUNT(*) AS n FROM fit_push_devices WHERE owner=?',[$owner])['n']>=10) {
                $db->rollBack();
                fit_fail(409,'Remove a reminder on another device before adding one.');
            }
            $db->prepare('INSERT INTO fit_push_devices(device,owner,account_version,revision,content,due) VALUES(?,?,?,?,?,?)')
                ->execute([$device,$owner,$version,$revision,$box,$due]);
        }
        $db->commit();
    } catch (Throwable $e) {
        if ($db->inTransaction()) $db->rollBack();
        if ($e instanceof PDOException && fit_duplicate($e)) fit_fail(409,'Device changed. Refresh and try again.');
        throw $e;
    }
}

function fit_push_remove(array $row): void
{
    fit_db()->prepare('DELETE FROM fit_push_devices WHERE device=? AND revision=?')->execute([$row['device'],$row['revision']]);
}

// No network while holding a database transaction. Reload both scopes of
// permission at the last moment, including account role/password revocations.
function fit_push_deliver(array $row,array $data,callable $send): int
{
    if (!fit_pwa_public()['notifications'] || !fit_row(
        'SELECT 1 FROM fit_push_devices d JOIN fit_users u ON d.owner=u.id AND d.account_version=u.version
         WHERE d.device=? AND d.revision=? AND u.disabled=0',[$row['device'],$row['revision']])) return 0;
    if ($data['key']!==fit_push_identity()['public']) {
        fit_push_remove($row);
        return 410;
    }
    $status=$send($data['endpoint']);
    if ($status===404 || $status===410) fit_push_remove($row);
    return $status;
}

function fitness_push(string $action,array $data): never
{
    $member=fit_user();
    $owner=$member['id'];
    if (array_key_exists('account',$data) && $data['account']!==$owner) fit_fail(409,'Account changed. Refresh Fitness.');
    if (!in_array($action,['push-status','push-subscribe','push-unsubscribe','push-test'],true)) fit_fail(404,'Unknown reminder operation.');
    $endpoint=$data['endpoint']??'';
    if (($action!=='push-status' || $endpoint!=='') && !fit_push_provider($endpoint)) {
        fit_fail(422,'This push provider is unsupported. Use Chrome, Firefox or Apple Web Push.');
    }
    $enabled=fit_pwa_public()['notifications'];
    $available=fit_push_ready();
    $version=(int)$_SESSION['version'];
    $key='';
    if ($action==='push-unsubscribe') fit_push_logout($endpoint);
    if ($enabled && $available) {
        try { $key=fit_push_identity()['public']; }
        catch (Throwable) { $available=false; }
    }
    if ($action==='push-subscribe'||$action==='push-test') {
        if (!$enabled) fit_fail(403,'Reminders are disabled.');
        if (!$available) fit_fail(503,'The server cannot send reminders. Check cURL, OpenSSL and private storage.');
    }
    if ($action==='push-subscribe') {
        fit_push_register($owner,$version,$endpoint,fit_text($data['time']??null),fit_text($data['zone']??null),$key);
    }
    $row=$endpoint!=='' && fit_push_table()?fit_row('SELECT * FROM fit_push_devices WHERE device=? AND owner=? AND account_version=?',
        [fit_push_id($endpoint),$owner,$version]):null;
    $settings=$row?fit_push_open($row):null;
    if ($settings && $key!=='' && $settings['key']!==$key) $settings=null;
    if ($settings) $_SESSION['pushDevice']=$row['device'];
    if ($action==='push-test') {
        if (!$settings) fit_fail(409,'Enable reminders on this device first.');
        fit_rate_limit('push-test',1,60,$owner);
        fit_rate_limit('push-endpoint',1,60,$row['device']);
        $status=fit_push_deliver($row,$settings,'fit_push_send');
        if (in_array($status,[404,410],true)) fit_fail(410,'Device subscription expired. Enable reminders again.');
        if (!in_array($status,[200,201,202],true)) fit_fail(502,'The push service did not accept the test. Try again later.');
    }
    $response=['available'=>$available,'enabled'=>$enabled,'publicKey'=>$key,'subscribed'=>(bool)$settings,
        'time'=>$settings['time']??null,'zone'=>$settings['zone']??null];
    $lastRun=(int)@filemtime(fit_dir().'/push-worker.last');
    $response['scheduled']=$lastRun>time()-900;
    if ($member['admin']) {
        $response['lastRun']=$lastRun;
        // Only show a copyable cron command for straightforward host paths.
        if (preg_match('~^/[A-Za-z0-9_./-]+$~D',__DIR__)) {
            $response['command']='php '.__DIR__.'/fitness-reminders.php';
        }
    }
    fit_ok($response);
}
