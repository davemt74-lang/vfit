<?php
declare(strict_types=1);
if (!defined('FITNESS_API')) { http_response_code(404); exit; }

require_once __DIR__.'/fitness-storage.php';
const FIT_ORIGIN = 'https://fitness.vp3.me';
const FIT_CALLBACK = FIT_ORIGIN.'/fitness-vp3.php';

function fit_fail(int $status, string $message): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=UTF-8');
    echo json_encode(['ok'=>false,'error'=>$message], JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}
function fit_ok(array $data=[]): never
{
    header('Content-Type: application/json; charset=UTF-8');
    echo json_encode(['ok'=>true]+$data, JSON_THROW_ON_ERROR|JSON_UNESCAPED_SLASHES);
    exit;
}
function fit_text(mixed $value): string
{
    return is_string($value) ? trim($value) : '';
}
function fit_private(string $path): string
{
    if (!is_dir($path) && !@mkdir($path,0700) && !is_dir($path)) {
        fit_fail(503,'Create a writable private .vp3-fitness folder outside public_html or set FITNESS_DATA_DIR.');
    }
    if (is_link($path) || !is_writable($path) || (fileperms($path)&0077)!==0) {
        fit_fail(503,'The Fitness data directory must be private and writable. Use permissions 0700.');
    }
    return $path;
}
// Public app branding can resolve the same path without booting the member
// session, creating a directory or exposing installation failures.
function fit_data_path(?string &$error=null): ?string
{
    $root=realpath($_SERVER['DOCUMENT_ROOT']??'');
    if (!$root || $root==='/') { $error='A dedicated document root is required.'; return null; }
    $path=rtrim(fit_text(getenv('FITNESS_DATA_DIR')),'/');
    $shared=preg_match('~^(.+?)/(public_html|www|htdocs|httpdocs|wwwroot)(?:/|$)~i',$root,$m);
    if ($path==='') {
        $home=$shared ? $m[1] : fit_text(getenv('HOME'));
        if (!$home || $home==='/' || $home==='/root' || !is_dir($home)) $home=dirname($root);
        $path=rtrim($home,'/').'/.vp3-fitness';
    }
    $parent=realpath(dirname($path));
    if ($path[0]!=='/' || !$parent || $parent==='/' || in_array(basename($path),['.','..'],true)) {
        $error='Set FITNESS_DATA_DIR to a private absolute folder on this host.'; return null;
    }
    $canonical=$parent.'/'.basename($path);
    if (str_starts_with($canonical.'/',$root.'/') ||
        str_starts_with($canonical.'/',realpath(__DIR__).'/') ||
        preg_match('~/(public_html|www|htdocs|httpdocs|wwwroot)(?:/|$)~i',$canonical)) {
        $error='Move the Fitness data directory outside the public web folders.'; return null;
    }
    return $canonical;
}
function fit_dir(): string
{
    static $dir;
    if (isset($dir)) return $dir;
    $canonical=fit_data_path($error);
    if ($canonical===null) fit_fail(503,$error);
    $dir=fit_private($canonical);
    return $dir;
}
// Initialize secrets under a lock. A temporary file is atomically renamed
// before any session can read it. Existing installations keep their own key.
function fit_secret(string $file, int $bytes): string
{
    $path=fit_dir().'/'.$file;
    if (is_link($path)) throw new RuntimeException('Invalid private file');
    if (!is_file($path)) {
        $lock=fopen(fit_dir().'/.initialize','c');
        if (!$lock || !flock($lock,LOCK_EX)) throw new RuntimeException('Private directory busy');
        try {
            clearstatcache(true,$path);
            if (!is_file($path)) {
                $value=bin2hex(random_bytes($bytes))."\n";
                $tmp=$path.'.'.bin2hex(random_bytes(8));
                if (file_put_contents($tmp,$value)!==strlen($value) || !rename($tmp,$path)) {
                    @unlink($tmp);
                    throw new RuntimeException('Private file is unavailable');
                }
            }
        } finally {
            flock($lock,LOCK_UN);
            fclose($lock);
        }
    }
    $text=trim((string)file_get_contents($path));
    if (strlen($text)!==2*$bytes || !preg_match('/^[0-9a-f]+$/D',$text)) {
        throw new RuntimeException('Invalid private file');
    }
    return $text;
}
function fit_key(): string
{
    static $key;
    if (isset($key)) return $key;
    if (!is_file(fit_dir().'/encryption.key') && fit_backend()!=='new') {
        fit_fail(503,'Restore encryption.key from the private Fitness backup before continuing.');
    }
    return $key=hex2bin(fit_secret('encryption.key',32));
}
function fit_seal(string $plaintext): string
{
    $nonce=random_bytes(12);
    $tag='';
    $body=openssl_encrypt($plaintext,'aes-256-gcm',fit_key(),OPENSSL_RAW_DATA,$nonce,$tag,'VP3 Fitness v1');
    if ($body===false || strlen($tag)!==16) throw new RuntimeException('Unable to seal data');
    return 'v1.'.base64_encode($nonce.$tag.$body);
}
function fit_open(string $sealed): string
{
    $raw=str_starts_with($sealed,'v1.')?base64_decode(substr($sealed,3),true):false;
    if ($raw===false || strlen($raw)<28) throw new RuntimeException('Invalid sealed data');
    $value=openssl_decrypt(substr($raw,28),'aes-256-gcm',fit_key(),OPENSSL_RAW_DATA,substr($raw,0,12),substr($raw,12,16),'VP3 Fitness v1');
    if ($value===false) throw new RuntimeException('Private data inaccessible');
    return $value;
}
function fit_row(string $sql, array $values=[]): ?array
{
    $stmt=fit_db()->prepare($sql);
    $stmt->execute($values);
    return $stmt->fetch()?:null;
}
function fit_rate_limit(string $purpose, int $max, int $window=900, ?string $identity=null): void
{
    $rateKey=hash_hkdf('sha256',fit_key(),32,'Fitness request limits v1');
    $key=hash_hmac('sha256',$purpose."\0".($identity??($_SERVER['REMOTE_ADDR']??'')),$rateKey);
    $now=time();
    if (fit_mysql()) {
        $q=fit_db()->prepare('INSERT INTO fit_limits(k,tries,expires) VALUES(?,1,?)
            ON DUPLICATE KEY UPDATE tries=IF(expires<=?,1,tries+1),expires=IF(expires<=?,?,expires)');
        $q->execute([$key,$now+$window,$now,$now,$now+$window]);
    } else {
        $q=fit_db()->prepare('INSERT INTO fit_limits VALUES(?,1,?) ON CONFLICT(k) DO UPDATE SET
            tries=CASE WHEN expires<=? THEN 1 ELSE tries+1 END,expires=CASE WHEN expires<=? THEN excluded.expires ELSE expires END');
        $q->execute([$key,$now+$window,$now,$now]);
    }
    if (random_int(1,50)===1) fit_db()->exec('DELETE FROM fit_limits WHERE expires<'.$now);
    if (fit_row('SELECT tries FROM fit_limits WHERE k=?',[$key])['tries']>$max) {
        header('Retry-After: '.$window);
        fit_fail(429,'Too many attempts. Please try again later.');
    }
}
function fit_rotate(?array $row=null): void
{
    $_SESSION=[];
    if (!session_regenerate_id(true)) throw new RuntimeException('Session unavailable');
    $_SESSION=['csrf'=>bin2hex(random_bytes(32)),'started'=>time(),'seen'=>time()];
    if ($row) {
        $_SESSION['uid']=$row['id'];
        $_SESSION['version']=(int)$row['version'];
    }
}
function fit_boot(bool $installer=false): void
{
    umask(0077);
    ini_set('display_errors','0');
    header('Cache-Control: no-store, private');
    header('Pragma: no-cache');
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: no-referrer');
    header('Content-Security-Policy: default-src \'none\'; frame-ancestors \'none\'');
    header('Cross-Origin-Resource-Policy: same-origin');
    if (PHP_VERSION_ID<80100) fit_fail(503,'This server needs PHP 8.1 or newer.');
    $host=strtolower($_SERVER['HTTP_HOST']??'');
    $secure=in_array(strtolower($_SERVER['HTTPS']??''),['on','1'],true);
    $local=fit_is_local();
    if (!$local && (!$secure || !in_array($host,['fitness.vp3.me','fitness.vp3.me:443'],true))) {
        fit_fail(403,'Open Fitness at https://fitness.vp3.me over HTTPS.');
    }
    if (($_SERVER['REQUEST_METHOD']??'')==='POST') {
        $origin=$local?(($secure?'https://':'http://').$host):FIT_ORIGIN;
        if ((isset($_SERVER['HTTP_ORIGIN']) && $_SERVER['HTTP_ORIGIN']!==$origin) ||
            (isset($_SERVER['HTTP_SEC_FETCH_SITE']) && $_SERVER['HTTP_SEC_FETCH_SITE']!=='same-origin')) {
            fit_fail(403,'Only requests from Fitness are accepted.');
        }
    }
    if (!$installer) fit_db();
    session_cache_limiter('');
    session_name($local?'VP3FitnessLocal':'__Host-VP3Fitness');
    session_save_path(fit_private(fit_dir().'/sessions'));
    session_set_cookie_params(['lifetime'=>0,'path'=>'/','domain'=>'','secure'=>!$local||$secure,'httponly'=>true,'samesite'=>'Lax']);
    if (!session_start(['use_strict_mode'=>1,'use_only_cookies'=>1,'use_trans_sid'=>0,'gc_maxlifetime'=>7200,'gc_probability'=>1,'gc_divisor'=>100])) {
        fit_fail(503,'Could not start a private Fitness session.');
    }
    $now=time();
    if (!isset($_SESSION['csrf'])) {
        $_SESSION=['csrf'=>bin2hex(random_bytes(32)),'started'=>$now,'seen'=>$now];
    } elseif ($now-($_SESSION['seen']??0)>7200 || $now-($_SESSION['started']??0)>86400) {
        fit_rotate();
    }
    $_SESSION['seen']=$now;
    if (!$installer && isset($_SESSION['uid']) && !fit_current()) fit_rotate();
}
// Existing admin flags remain authoritative. Only delegated roles need a row.
function fit_role_definitions(): array
{
    return ['fit_member_roles' => "
        user_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
        member_role VARCHAR(12) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        FOREIGN KEY (user_id) REFERENCES fit_users (id) ON DELETE CASCADE"];
}
function fit_role(array $row): string
{
    if (!empty($row['admin'])) return 'admin';
    $role=$row['member_role']??null;
    return in_array($role,['coach','trainer'],true)?$role:'customer';
}
function fit_role_modes(string $role): array
{
    return match ($role) {
        'admin'=>['training','workout','coach'],
        'coach'=>['workout','coach'],
        'trainer'=>['training','workout'],
        default=>['workout'],
    };
}
function fit_current(): ?array
{
    if (!isset($_SESSION['uid'])) return null;
    $sql='SELECT u.*,r.member_role FROM fit_users u LEFT JOIN fit_member_roles r ON r.user_id=u.id
          WHERE u.id=? AND u.disabled=0 AND u.version=?';
    $args=[$_SESSION['uid'],$_SESSION['version']];
    try {
        return fit_row($sql,$args);
    } catch (PDOException $error) {
        // Upgrade existing sites only if the role table is missing. Avoid DDL
        // on routine camera polling, or inside a caller's transaction.
        $db=fit_db();
        if ($db->inTransaction() || !str_contains($error->getMessage(),'fit_member_roles')) throw $error;
        if (fit_mysql() && $error->getCode()==='42S02') {
            $columns=fit_role_definitions()['fit_member_roles'];
            $db->exec("CREATE TABLE IF NOT EXISTS fit_member_roles ($columns)
                ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
        } elseif (!fit_mysql() && str_contains($error->getMessage(),'no such table')) {
            $db->exec('CREATE TABLE IF NOT EXISTS fit_member_roles (
                user_id TEXT PRIMARY KEY REFERENCES fit_users(id) ON DELETE CASCADE,
                member_role TEXT NOT NULL)');
        } else {
            throw $error;
        }
        return fit_row($sql,$args);
    }
}
function fit_public(array $row): array
{
    $role=fit_role($row);
    $modes=fit_role_modes($role);
    return [
        'id'=>$row['id'],'name'=>$row['name'],'email'=>$row['email'],
        'role'=>$role,'allowedModes'=>$modes,'mode'=>in_array($row['mode'],$modes,true)?$row['mode']:'workout',
        'admin'=>(bool)$row['admin'],'vp3'=>$row['vp3_id']!==null,'hasPassword'=>$row['password_hash']!==null
    ];
}
function fit_user(): array
{
    $row=fit_current();
    if (!$row) fit_fail(401,'Sign in to your Fitness account.');
    return fit_public($row);
}
function fit_admin(): array
{
    $user=fit_user();
    if (!$user['admin']) fit_fail(403,'Administrator access required.');
    return $user;
}
function fit_session(string $nutritionWarning=''): never
{
    $row=fit_current();
    $config=fit_row('SELECT client, shared FROM fit_vp3 WHERE singleton=1');
    $status=['user'=>$row?fit_public($row):null,'csrf'=>$_SESSION['csrf'],'setup'=>false,
        'vp3Ready'=>$config!==null,'vp3Callback'=>FIT_CALLBACK];
    if (!empty($row['admin'])) {
        $status['vp3Client']=$config['client']??'';
        $status['vp3Shared']=!empty($config['shared']);
    }
    if ($nutritionWarning!=='') $status['nutritionWarning']=$nutritionWarning;
    fit_ok($status);
}
function fit_name(mixed $value): string
{
    $name=fit_text($value);
    if (!preg_match('/^[^\x00-\x1f\x7f]{1,64}$/uD',$name)) fit_fail(422,'Enter a name with 1 to 64 characters.');
    return $name;
}
function fit_email(mixed $value): string
{
    $email=strtolower(fit_text($value));
    if (strlen($email)>254 || !filter_var($email,FILTER_VALIDATE_EMAIL)) fit_fail(422,'Enter a valid email address.');
    return $email;
}
function fit_mode(mixed $value): string
{
    if (!in_array($value,['training','workout','coach'],true)) fit_fail(422,'Choose Training, Workout or Coach.');
    return $value;
}
function fit_password(mixed $value): string
{
    if (!is_string($value) || strlen($value)<12 || strlen($value)>72 || trim($value)==='' || str_contains($value,"\0")) {
        fit_fail(422,'Use a password between 12 and 72 bytes.');
    }
    if (defined('PASSWORD_ARGON2ID')) {
        return password_hash($value,PASSWORD_ARGON2ID,['memory_cost'=>19456,'time_cost'=>2,'threads'=>1]);
    }
    return password_hash($value,PASSWORD_BCRYPT,['cost'=>12]);
}
function fit_verify(mixed $pass, ?array $row): bool
{
    $dummy=defined('PASSWORD_ARGON2ID')?
        '$argon2id$v=19$m=19456,t=2,p=1$WklFNjZzYTJleG9GNGpJSQ$z7wx0tik4dmwyWICDUNg9vRDvk12QC8XYBp252cW2KQ':
        '$2y$12$ay4N4yyaGwA2jtxTGB3jyO9yvdbPZjchwppZlVHK3asAQS44Ptkii';
    if (!is_string($pass) || strlen($pass)>72 || str_contains($pass,"\0")) return false;
    return password_verify($pass,$row['password_hash']??$dummy) && isset($row['password_hash']) && !$row['disabled'];
}
function fit_sign_in(array $row): void
{
    if (!empty($row['disabled'])) fit_fail(403,'This account is unavailable.');
    fit_db()->prepare('UPDATE fit_users SET last_login=? WHERE id=?')->execute([time(),$row['id']]);
    fit_rotate($row);
}
function fit_register(array $data): never
{
    fit_rate_limit('join',14);
    $id=bin2hex(random_bytes(16));
    $name=fit_name($data['name']??null);
    $email=fit_email($data['email']??null);
    $hash=fit_password($data['password']??null);
    // A saved mode preference never grants membership permissions.
    $mode=fit_mode($data['mode']??'workout');
    if (!in_array($mode,fit_role_modes('customer'),true)) $mode='workout';
    try {
        $stmt=fit_db()->prepare('INSERT INTO fit_users(id,name,email,password_hash,admin,mode,created,last_login)
            VALUES(?,?,?,?,0,?,?,?)');
        $stmt->execute([$id,$name,$email,$hash,$mode,time(),time()]);
    } catch (PDOException $e) {
        if (!fit_duplicate($e)) throw $e;
        fit_fail(409,'Unable to create that account. Sign in or choose another email.');
    }
    fit_sign_in(fit_row('SELECT * FROM fit_users WHERE id=?',[$id]));
    fit_session();
}
function fit_account_action(string $action,array $data): never
{
    if (in_array($action,['setup','setup-unlock'],true)) fit_fail(409,'Site setup is closed.');
    if ($action==='register') fit_register($data);
    if ($action==='login') {
        fit_rate_limit('login',30);
        $email=fit_email($data['email']??null);
        fit_rate_limit('email',12,900,$email);
        $row=fit_row('SELECT * FROM fit_users WHERE email=?',[$email]);
        if (!fit_verify($data['password']??null,$row)) fit_fail(401,'Email or password did not match.');
        fit_sign_in($row);
        fit_session();
    }
    if ($action==='logout') {
        // Notification cleanup must never prevent the user from signing out.
        if (isset($_SESSION['uid'])) {
            require_once __DIR__.'/fitness-push.php';
            try { fit_push_logout($data['pushEndpoint']??null); } catch (Throwable) { error_log('Fitness reminder cleanup could not complete.'); }
        }
        fit_rotate();
        fit_session();
    }
    $user=fit_user();
    if ($action==='preference') {
        $name=fit_name($data['name']??$user['name']);
        $mode=fit_mode($data['mode']??$user['mode']);
        if (!in_array($mode,$user['allowedModes'],true)) $mode='workout';
        fit_db()->prepare('UPDATE fit_users SET name=?,mode=? WHERE id=?')->execute([$name,$mode,$user['id']]);
        fit_session();
    }
    if ($action==='password' || $action==='vp3-detach') {
        fit_rate_limit('password',10,900,$user['id']);
        $row=fit_current();
        if (!$row || ($row['password_hash']!==null && !fit_verify($data[$action==='password'?'currentPassword':'password']??null,$row))) {
            fit_fail(403,'The current Fitness password was not accepted.');
        }
        if ($action==='password') {
            $hash=fit_password($data['password']??null);
            $q=fit_db()->prepare('UPDATE fit_users SET password_hash=?,version=version+1 WHERE id=? AND version=? AND disabled=0');
            $q->execute([$hash,$row['id'],$row['version']]);
        } else {
            if ($row['password_hash']===null) fit_fail(409,'Set a Fitness password before unlinking VP3.');
            $q=fit_db()->prepare('UPDATE fit_users SET vp3_id=NULL,version=version+1 WHERE id=? AND version=? AND disabled=0');
            $q->execute([$row['id'],$row['version']]);
        }
        if (!$q->rowCount()) fit_fail(409,'Account changed. Sign in again.');
        $warning='';
        if ($action==='vp3-detach' && !empty($row['vp3_id'])) {
            require_once __DIR__.'/fitness-nutrition29.php';
            if (!fit_nutrition_detach29(fit_db(),$row)) {
                $warning='Unlinked locally. Clear any remaining nutrition summaries in VP3 Connections.';
            }
        }
        fit_rotate(fit_row('SELECT * FROM fit_users WHERE id=?',[$row['id']]));
        fit_session($warning);
    }
    fit_fail(404,'Unknown account operation.');
}
