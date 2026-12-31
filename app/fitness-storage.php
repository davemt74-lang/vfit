<?php
declare(strict_types=1);
if (!defined('FITNESS_API')) { http_response_code(404); exit; }

// A configured MySQL site must never fall back to SQLite or restart installation.
function fit_connection_options(): array
{
    return [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,
            PDO::ATTR_STRINGIFY_FETCHES=>false];
}

function fit_is_local(): bool
{
    return in_array(PHP_SAPI,['cli','cli-server'],true)
        && (bool)preg_match('/^(?:localhost|127\.0\.0\.1|\[::1\])(?::[0-9]{1,5})?$/Di',$_SERVER['HTTP_HOST']??'')
        && in_array($_SERVER['REMOTE_ADDR']??'',['127.0.0.1','::1'],true);
}

function fit_mysql_connection(array $params): PDO
{
    if (!extension_loaded('pdo_mysql')) throw new RuntimeException('Missing PDO MySQL');
    $dsn='mysql:host='.$params['host'].';port='.$params['port'].';dbname='.$params['database'].';charset=utf8mb4';
    try {
        $db=new PDO($dsn,$params['username'],$params['password'],fit_connection_options()+[
            PDO::ATTR_TIMEOUT=>6,PDO::ATTR_EMULATE_PREPARES=>false,
            PDO::MYSQL_ATTR_LOCAL_INFILE=>false, PDO::MYSQL_ATTR_MULTI_STATEMENTS=>false,
        ]);
    } catch (PDOException $error) {
        if ($params['host']!=='localhost' || (int)($error->errorInfo[1]??0)!==2002) throw $error;
        $params['host']='127.0.0.1';
        return fit_mysql_connection($params);
    }
    $db->exec("SET SESSION time_zone='+00:00'");
    return $db;
}

function fit_install_lock()
{
    $path=fit_dir().'/.install.lock';
    if (is_link($path)) throw new RuntimeException('Invalid installation lock');
    $handle=fopen($path,'c');
    if (!$handle||!flock($handle,LOCK_EX)) throw new RuntimeException('Cannot lock installation');
    clearstatcache();
    return $handle;
}

function fit_mysql_saved(string $path): array
{
    if (is_link($path)||!is_file($path)||!is_file(fit_dir().'/encryption.key')) {
        throw new RuntimeException('Restore the private database configuration and key');
    }
    $message=fit_open((string)file_get_contents($path));
    if (!str_starts_with($message,"db171\n")) throw new RuntimeException('Invalid database settings');
    return json_decode(substr($message,6),true,10,JSON_THROW_ON_ERROR);
}

function fit_mysql_verify(PDO $db,string $site): bool
{
    $row=$db->query('SELECT site,owner FROM fit_installed WHERE done=1')->fetch();
    if (!$row || !hash_equals($site,$row['site'])) throw new RuntimeException('Different database');
    return (bool)$row['owner'];
}

function fit_backend(): string
{
    $dir=fit_dir();
    if (is_file($dir.'/database.box')||is_link($dir.'/database.box')) return 'mysql';
    if (file_exists($dir.'/mysql.installed')) {
        fit_fail(503,'Restore database.box from your private Fitness backup. Installation is locked.');
    }
    if (file_exists($dir.'/database.pending')) {
        // Recover a completed transaction even if PHP stopped just before the rename.
        $lock=fit_install_lock();
        try {
            if (is_file($dir.'/database.box')) return 'mysql';
            if (is_file($dir.'/database.pending')) {
                $params=fit_mysql_saved($dir.'/database.pending');
                if (fit_mysql_verify(fit_mysql_connection($params),$params['site'])) {
                    fit_publish_mysql();
                    return 'mysql';
                }
                if (!unlink($dir.'/database.pending')) throw new RuntimeException('Pending settings unavailable');
            }
        } finally { fclose($lock); }
    }
    $old=$dir.'/fitness.sqlite';
    if (!file_exists($old)&&!is_link($old)) return 'new';
    if (!extension_loaded('pdo_sqlite') || is_link($old) || !is_file($old)) {
        fit_fail(503,'An existing Fitness database was found. Check the private folder and enable PDO SQLite to open it.');
    }
    // Opening the old R17 landing page could leave an unclaimed, empty database.
    $legacy=fit_sqlite();
    if ($legacy->query('SELECT 1 FROM fit_users LIMIT 1')->fetchColumn()) return 'sqlite';
    if ($legacy->query("SELECT 1 FROM sqlite_master WHERE type='table' AND name='fit_installed'")->fetchColumn()
        && $legacy->query('SELECT 1 FROM fit_installed LIMIT 1')->fetchColumn()) return 'sqlite';
    return 'new';
}

function fit_publish_mysql(): void
{
    $dir=fit_dir();
    if (!rename($dir.'/database.pending',$dir.'/database.box')) throw new RuntimeException('Cannot publish settings');
    if (file_put_contents($dir.'/mysql.installed',"R17.1\n",LOCK_EX)===false) throw new RuntimeException('Setup complete, cannot write installation guard');
    @unlink($dir.'/owner-setup.txt');
}

function fit_sqlite(): PDO
{
    static $db;
    if (isset($db)) return $db;
    $db=new PDO('sqlite:'.fit_dir().'/fitness.sqlite',null,null,fit_connection_options());
    $db->exec('PRAGMA busy_timeout=6000; PRAGMA foreign_keys=ON;');
    return $db;
}

function fit_mysql(): bool
{
    return fit_db()->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql';
}

function fit_duplicate(PDOException $e): bool
{
    $code=(int)($e->errorInfo[1]??0);
    return $code===1062 || ($code===19 && preg_match('/(?:UNIQUE|PRIMARY KEY) constraint failed/i',(string)($e->errorInfo[2]??'')));
}

function fit_db(): PDO
{
    static $conn;
    if ($conn) return $conn;
    $driver=fit_backend();
    if ($driver==='new') {
        if (($_SERVER['REQUEST_METHOD']??'')==='GET' && ($_GET['action']??'')==='session') {
            fit_ok(['installer'=>true,'user'=>null,'csrf'=>'','setup'=>true]);
        }
        fit_fail(409,'Finish site setup in install.php first.');
    }
    if (!extension_loaded('openssl')) fit_fail(503,'Enable OpenSSL for PHP.');
    if ($driver==='sqlite') return $conn=fit_sqlite();
    try {
        $params=fit_mysql_saved(fit_dir().'/database.box');
        $db=fit_mysql_connection($params);
        if (!fit_mysql_verify($db,$params['site'])) throw new RuntimeException('Incomplete database');
        return $conn=$db;
    } catch (Throwable $e) {
        fit_fail(503,'Fitness cannot access its installed database. Check MySQL and the private database.box and encryption.key files.');
    }
}
