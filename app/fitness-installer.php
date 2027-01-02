<?php
declare(strict_types=1);
if (!defined('FITNESS_API')) { http_response_code(404); exit; }

function fit_install_checks(): array
{
    $checks=[];
    $add=static function(string $label,bool $pass,string $fix,bool $optional=false) use (&$checks) {
        $detail=$pass?'':$fix;
        $checks[]=compact('label','pass','detail','optional');
    };
    $add('PHP '.PHP_VERSION,PHP_VERSION_ID>=80100,'Select PHP 8.1 or later.');
    $add('PDO MySQL',extension_loaded('pdo_mysql') && extension_loaded('pdo'),'Enable pdo_mysql in PHP Extensions.');
    $add('OpenSSL',extension_loaded('openssl') && in_array('aes-256-gcm',openssl_get_cipher_methods(),true),'Enable PHP OpenSSL with AES-GCM.');
    $add('Sessions & Fileinfo',extension_loaded('session') && extension_loaded('fileinfo') && function_exists('session_start'),'Enable PHP sessions and fileinfo.');
    $missing=[];
    foreach (explode(' ','index.php index.html studio.html dashboard.css dashboard.js fitness-account.js fitness-learning32.php calibration32.js rooms32.js ai-panel.css ai-panel.js fitness-api.php fitness-auth.php fitness-vp3.php fitness-cloud.php fitness-journal.php fitness-partners30.php partners30.js partners30.css vp3-scene30.js interactions30.js motion-lab31.js pair-input31.js pair-studio30.js pair-studio30.css fitness-admin.php fitness-ai.php fitness-reports.php vp3-bridge.php .htaccess coach.html vp3-splash-r12.png vp3-motion.php vp3-vision-r14.js fitness-body.php body15.css body15.js progress15.js capture15.js capture15.css fitness-phone.php phone.html peer17.js phone17.js phone-motion.js fitness-storage.php fitness-installer.php fitness-schema.php install.php install.css install.js studio.php fitness-shop.php store.css store.js business.css business.js fitness-schedule.php fitness-clients.php booking.js booking.css calendar.js calendar.css food-staples.js food.js food.css fitness-food.php fitness-food-ai.php fitness-diary29.php fitness-nutrition29.php meal-storage29.js food-editor29.js meal-plan29.js meal-plan29.css nutrition29.js nutrition29.css nutrition-share29.js meal-worker29.js meal-offline29.html meal-offline29.js home/media/food.webp manifest.php app-icon.php fitness-pwa.php fitness-push.php fitness-reminders.php pwa.js pwa.css quick-add.js quick-add.css home/pwa/icon-180.png home/pwa/icon-192.png home/pwa/icon-512.png home/landing.js home/landing.css home/media/motion.webp home/media/workouts.webp home/media/bicycle.jpg home/media/bicycle.mp4 home/media/bicycle-mobile.mp4 home/media/bicycle.webm home/media/chair.jpg home/media/chair.mp4 home/media/chair-mobile.mp4 home/media/chair.webm home/media/free.jpg home/media/free.mp4 home/media/free-mobile.mp4 home/media/free.webm home/type/DMMono_400Regular.ttf home/type/DMSans_400Regular.ttf home/type/DMSans_700Bold.ttf home/type/Archivo.ttf home/type/Impact.ttf home/type/dm-mono-OFL.txt home/type/dm-sans-OFL.txt home/type/archivo-OFL.txt home/type/barlow-condensed-OFL.txt studio-view.php vision/vision_bundle.js vision/vision_wasm_internal.js vision/vision_wasm_internal.wasm vision/hand_landmarker.task vision/model-notice.txt vision/model-license.txt vision/pose_landmarker_lite.task') as $f) {
        if (!is_readable(__DIR__.'/'.$f) || !filesize(__DIR__.'/'.$f)) $missing[]=$f;
    }
    $add('Application files',!$missing,'Extract the entire ZIP, including hidden files. Missing files include '.implode(', ',array_slice($missing,0,3)).'.');
    $add('cURL',extension_loaded('curl'),'Enable PHP cURL to use connected services.',true);
    return $checks;
}
function fit_install_prefix(): string
{
    if (fit_is_local()) return '';
    $prefix=trim((string)getenv('FITNESS_DB_PREFIX'));
    if ($prefix==='') {
        if (preg_match('~^/home[0-9]*/([a-zA-Z0-9_-]+)/~',realpath(__DIR__).'/',$match)) $prefix=$match[1].'_';
        else $prefix=get_current_user().'_';
    }
    if (!preg_match('/^[A-Za-z0-9][A-Za-z0-9_-]{0,30}_$/D',$prefix)) {
        fit_fail(503,'Set FITNESS_DB_PREFIX to your cPanel database prefix, including the trailing underscore.');
    }
    return $prefix;
}
function fit_install_limit(): void
{
    $file=fit_dir().'/.attempts-'.hash('sha256',$_SERVER['REMOTE_ADDR']??'unknown');
    $stream=fopen($file,'c+');
    if (!$stream || !flock($stream,LOCK_EX)) throw new RuntimeException();
    try {
        $attempt=json_decode((string)stream_get_contents($stream),true);
        if (($attempt['expires']??0)<=time()) $attempt=['tries'=>0,'expires'=>time()+600];
        if (++$attempt['tries']>15) {
            header('Retry-After: '.($attempt['expires']-time()));
            fit_fail(429,'Too many connection attempts. Please wait ten minutes before trying again.');
        }
        rewind($stream);
        if (!ftruncate($stream,0)||!fwrite($stream,json_encode($attempt))) throw new RuntimeException();
    } finally { fclose($stream); }
}
function fit_install_credentials(array $input): array
{
    $host=strtolower(fit_text($input['host']??'localhost'));
    $port=filter_var($input['port']??3306,FILTER_VALIDATE_INT,['options'=>['min_range'=>1,'max_range'=>65535]]);
    $database=fit_text($input['database']??null);
    $username=fit_text($input['username']??null);
    $password=$input['password']??null;
    if (!in_array($host,['localhost','127.0.0.1'],true) || !$port ||
        (!fit_is_local() && $port!==(int)(getenv('FITNESS_DB_PORT')?:3306))) {
        fit_fail(422,'Use the local MySQL host and configured port, normally localhost and 3306.');
    }
    if ($port!==3306) $host='127.0.0.1';
    $prefix=fit_install_prefix();
    if (!preg_match('/^[A-Za-z0-9_-]{1,64}$/D',$database) || !preg_match('/^[A-Za-z0-9_-]{1,80}$/D',$username)
        || !str_starts_with($database,$prefix) || !str_starts_with($username,$prefix)
        || in_array(strtolower($username),['root','mysql','admin'],true) || $username===$prefix || $database===$prefix) {
        fit_fail(422,'Enter the full database and user names shown in cPanel, including your account prefix. Use a dedicated database user.');
    }
    if (!is_string($password) || $password==='' || strlen($password)>1024 || str_contains($password,"\0")) {
        fit_fail(422,'Enter the password for that MySQL user.');
    }
    $site=fit_secret('install-id',16);
    return compact('host','port','database','username','password','site');
}
function fit_install_open(array $settings): array
{
    try {
        $db=fit_mysql_connection($settings);
        $info=$db->query('SELECT DATABASE() AS dbname, VERSION() AS v, @@max_allowed_packet AS packet, CURRENT_USER() AS account')->fetch();
        if ($settings['database']!==$info['dbname'] || explode('@',$info['account'])[0]!==$settings['username']) {
            fit_fail(422,'The MySQL account or database did not match your entries. Check the cPanel names.');
        }
    } catch (PDOException $e) {
        fit_fail(422,'MySQL connection failed. Check the full cPanel names, database password and user assignment, then try again.');
    }
    $maria=stripos($info['v'],'mariadb')!==false;
    $version=preg_replace('/^5\.5\.5-/','',$info['v']);
    if (!preg_match('/^(\d+\.\d+\.\d+)/',$version,$v) || version_compare($v[1],$maria?'10.5.0':'8.0.0','<')) {
        fit_fail(422,'This site requires MySQL 8.0 or later, or MariaDB 10.5 or later.');
    }
    if ((int)$info['packet']<4194304) fit_fail(422,'Ask your host to set max_allowed_packet to at least 4 MB for photos and recordings.');
    $tables=$db->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN);
    // The random staging name is private to this installation. A crash before
    // the initial rename can be retried even if the first insert never ran.
    $staging='fit_start_'.$settings['site'];
    if ($tables && $tables!==[$staging]) {
        $known=array_merge(['fit_users','fit_limits','fit_vp3','fit_installed'],fit_mysql_feature_names());
        if (!in_array('fit_installed',$tables,true)||array_diff($tables,$known)) {
            fit_fail(409,'Choose a dedicated empty database. This one already contains tables.');
        }
        try {
            if (fit_mysql_verify($db,$settings['site']) ||
                (in_array('fit_users',$tables,true) && $db->query('SELECT 1 FROM fit_users LIMIT 1')->fetchColumn())) {
                fit_fail(409,'This database is already installed. Choose an empty database.');
            }
        } catch (Throwable $e) {
            fit_fail(409,'This database belongs to another installation. Choose a new empty database.');
        }
    }
    return [$db,($maria?'MariaDB ':'MySQL ').$v[1],$tables];
}
function fit_install_tables(PDO $db,string $site,array $tables): void
{
    $engine=' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
    $id='CHAR(32) CHARACTER SET ascii COLLATE ascii_bin';
    if (!preg_match('/^[a-f0-9]{32}$/D',$site)) throw new RuntimeException('Invalid installation ID');
    $staging='fit_start_'.$site;
    if (!$tables || $tables===[$staging]) {
        $db->exec("CREATE TABLE IF NOT EXISTS $staging(done TINYINT PRIMARY KEY,site $id NOT NULL UNIQUE,owner $id NULL)".$engine);
        $db->prepare("INSERT INTO $staging(done,site) VALUES(1,?) ON DUPLICATE KEY UPDATE done=1")->execute([$site]);
        $db->exec("RENAME TABLE $staging TO fit_installed");
    }
    $db->exec("CREATE TABLE IF NOT EXISTS fit_users(
        id $id PRIMARY KEY, name VARCHAR(64) NOT NULL,
        email VARCHAR(254) CHARACTER SET ascii COLLATE ascii_general_ci NOT NULL UNIQUE,
        password_hash VARCHAR(255) NULL, admin TINYINT NOT NULL DEFAULT 0,
        vp3_id VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin NULL UNIQUE,
        mode VARCHAR(20) NOT NULL DEFAULT 'training',created BIGINT NOT NULL,
        last_login BIGINT NOT NULL,version INT NOT NULL DEFAULT 1,disabled TINYINT NOT NULL DEFAULT 0
    )".$engine);
    $db->exec('CREATE TABLE IF NOT EXISTS fit_limits(k CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
        tries INT NOT NULL, expires BIGINT NOT NULL)'.$engine);
    $db->exec('CREATE TABLE IF NOT EXISTS fit_vp3(singleton INT PRIMARY KEY,client VARCHAR(64) NOT NULL,
        secret TEXT NOT NULL,shared TINYINT NOT NULL DEFAULT 0)'.$engine);
    fit_mysql_features($db);
    $actual=$db->query('SHOW TABLE STATUS')->fetchAll();
    if (count($actual)!==4+count(fit_mysql_feature_names())) throw new RuntimeException('Unexpected tables');
    foreach ($actual as $t) if ($t['Engine']!=='InnoDB') throw new RuntimeException('InnoDB required');
}

function fit_install_finish(array $input): never
{
    $draft=$_SESSION['database']??null;
    if (!$draft || $draft['expires']<time()) {
        unset($_SESSION['database']);
        fit_fail(409,'Connection expired. Return to the database step and test the connection again.');
    }
    $name=fit_name($input['name']??null);
    $email=fit_email($input['email']??null);
    if (($input['password']??null)!==($input['confirm']??null)) fit_fail(422,'The admin passwords do not match.');
    $hash=fit_password($input['password']??null);
    $dir=fit_dir();
    $sealed=$draft['box'];
    if (!is_file($dir.'/encryption.key')) fit_fail(503,'The private key is missing. Return to the database step.');
    $plain=fit_open($sealed);
    if (!str_starts_with($plain,"db171\n")) throw new RuntimeException();
    $settings=json_decode(substr($plain,6),true,10,JSON_THROW_ON_ERROR);
    $id=bin2hex(random_bytes(16));
    $lock=fit_install_lock();
    try {
        foreach (['database.box','database.pending','mysql.installed'] as $file) {
            if (file_exists($dir.'/'.$file)) fit_fail(409,'Setup has already finished or is in progress. Reload to check the site.');
        }
        [$db,,$tables]=fit_install_open($settings);
        // DDL can commit implicitly on MySQL. Only the final two owner changes
        // belong to the installation transaction. DDL can resume by site ID.
        fit_install_tables($db,$settings['site'],$tables);
        $tmp=$dir.'/.database-'.$id;
        if (file_put_contents($tmp,$sealed,LOCK_EX)!==strlen($sealed) || !rename($tmp,$dir.'/database.pending')) {
            @unlink($tmp);
            throw new RuntimeException('Cannot save private settings');
        }
        $db->beginTransaction();
        $q=$db->prepare('UPDATE fit_installed SET owner=? WHERE site=? AND done=1 AND owner IS NULL');
        $q->execute([$id,$settings['site']]);
        if ($q->rowCount()!==1) throw new RuntimeException('Owner unavailable');
        $db->prepare('INSERT INTO fit_limits (k,tries,expires) VALUES(?,1,?)')->execute([$id,time()]);
        $db->prepare('DELETE FROM fit_limits WHERE k=?')->execute([$id]);
        $db->prepare('INSERT INTO fit_users(id,name,email,password_hash,admin,created,last_login) VALUES(?,?,?,?,1,?,?)')
           ->execute([$id,$name,$email,$hash,time(),time()]);
        $db->commit();
        fit_publish_mysql();
    } catch (PDOException $e) {
        if (isset($db) && $db->inTransaction()) $db->rollBack();
        fit_fail(422,'MySQL could not complete setup. Assign the user all privileges on the dedicated Fitness database, then reload and try again.');
    } finally { fclose($lock); }
    fit_rotate(['id'=>$id,'version'=>1]);
    fit_ok(['installed'=>true]);
}
function fit_install(): never
{
    umask(0077);
    $action=fit_text($_GET['action']??null);
    if (!in_array($action,['check','database','finish'],true)) fit_fail(404,'Unknown setup step.');
    if (strtolower(trim(explode(';',$_SERVER['CONTENT_TYPE']??'')[0]))!=='application/json') fit_fail(415,'Use JSON for setup.');
    $raw=file_get_contents('php://input',false,null,0,8193);
    if (strlen($raw)>8192) fit_fail(413,'This request is too large.');
    $input=json_decode($raw,true,5);
    if (!is_array($input)) fit_fail(400,'Invalid form data.');
    $checks=fit_install_checks();
    $ready=true;
    foreach ($checks as $check) if (!$check['optional'] && !$check['pass']) $ready=false;
    if (!extension_loaded('session') || !function_exists('session_start') || !extension_loaded('openssl') || !is_readable(__DIR__.'/fitness-schema.php')) {
        if ($action==='check') fit_ok(['checks'=>$checks,'ready'=>false,'installed'=>false]);
        fit_fail(503,'Review the required server checks.');
    }
    fit_boot(true);
    if ($action!=='check' && !hash_equals($_SESSION['csrf'],$_SERVER['HTTP_X_CSRF_TOKEN']??'')) fit_fail(403,'Session changed. Reload setup.');
    if (fit_backend()!=='new') {
        unset($_SESSION['database']);
        if ($action==='check') fit_ok(['installed'=>true]);
        fit_fail(409,'Setup is closed. Sign in to Fitness.');
    }
    if ($action==='check') {
        $tmp=fit_dir().'/.probe-'.bin2hex(random_bytes(12));
        $pass=false;
        try {
            $lock=fit_install_lock();
            $pass=file_put_contents($tmp,'ok',LOCK_EX)===2 && rename($tmp,$tmp.'.done')
                && file_get_contents($tmp.'.done')==='ok' && unlink($tmp.'.done');
        } finally {
            if (isset($lock)) fclose($lock);
            @unlink($tmp); @unlink($tmp.'.done');
        }
        $checks[]=['label'=>'Private storage & sessions','pass'=>$pass,'detail'=>$pass?'':'Check write permissions for .vp3-fitness.'];
        $checks[]=['label'=>fit_is_local()?'Local test server':'HTTPS · fitness.vp3.me','pass'=>true];
        fit_ok(['checks'=>$checks,'ready'=>$pass && $ready,'installed'=>false,'csrf'=>$_SESSION['csrf']]);
    }
    if (!$ready) fit_fail(503,'Resolve the required server checks before continuing.');
    require_once __DIR__.'/fitness-schema.php';
    if ($action==='database') {
        unset($_SESSION['database']);
        $settings=fit_install_credentials($input);
        fit_install_limit();
        [, $engine]=fit_install_open($settings);
        $box=fit_seal("db171\n".json_encode($settings,JSON_THROW_ON_ERROR));
        fit_rotate();
        $_SESSION['database']=['expires'=>time()+1200,'box'=>$box];
        fit_ok(['engine'=>$engine,'csrf'=>$_SESSION['csrf']]);
    }
    fit_install_finish($input);
}
