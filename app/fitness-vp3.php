<?php
declare(strict_types=1);
// VP3 Connected Sites issues short-lived authorization codes. Fitness only
// requests identity. No VP3 credentials, bearer or refresh tokens are saved.
const FIT_VP3_ORIGIN='https://vp3.me';
const FIT_VP3_SCOPE='account.identity.read';

function fit_vp3_client(): ?array
{
    $row=fit_row('SELECT * FROM fit_vp3 WHERE singleton=1');
    if (!$row) return null;
    if ($row['shared']) {
        $path=fit_dir().'/vp3-client-secret';
        if (is_link($path) || !is_file($path)) return null;
        $secret=trim((string)file_get_contents($path));
    } else {
        $secret=fit_open($row['secret']);
    }
    if (strlen($secret)<32) return null;
    return ['client_id'=>$row['client'],'client_secret'=>$secret];
}
function fit_vp3_save(array $data): never
{
    fit_admin();
    if (($data['disable']??false)===true) {
        fit_db()->exec('DELETE FROM fit_vp3');
        @unlink(fit_dir().'/vp3-client-secret');
        fit_session();
    }
    $shared=($data['shared']??false)===true;
    $id=fit_text($data['clientId']??'fitness');
    if ($id!=='fitness') fit_fail(422,'Use the registered Fitness client ID.');
    if ($shared) {
        fit_secret('vp3-client-secret',32);
        $sealed='';
    } else {
        $secret=fit_text($data['clientSecret']??'');
        if ($secret==='') {
            $existing=fit_row('SELECT * FROM fit_vp3 WHERE singleton=1');
            if (!$existing || $existing['shared']) fit_fail(422,'Enter the shared client secret.');
            $sealed=$existing['secret'];
        } else {
            if (!preg_match('/^[!-~]{32,160}$/D',$secret)) fit_fail(422,'Use a client secret with 32 to 160 printable characters.');
            $sealed=fit_seal($secret);
        }
    }
    fit_db()->prepare('REPLACE INTO fit_vp3(singleton,client,secret,shared) VALUES(1,?,?,?)')
        ->execute([$id,$sealed,(int)$shared]);
    if (!$shared) @unlink(fit_dir().'/vp3-client-secret');
    fit_session();
}
function fit_vp3_action(string $action,array $data): never
{
    if ($action==='vp3-config') fit_vp3_save($data);
    $client=fit_vp3_client();
    if (!$client) fit_fail(409,'VP3 sign-in is awaiting administrator setup.');
    if (!extension_loaded('curl')) fit_fail(503,'Enable PHP cURL to use VP3 sign-in.');
    $intent=$data['intent']??null;
    if (!in_array($intent,['login','attach','reconnect'],true)) fit_fail(422,'Choose VP3 sign-in or linking.');
    $user=fit_current();
    if ($intent==='attach') {
        fit_user();
        if (isset($user['vp3_id'])) fit_fail(409,'This account is already linked.');
    } elseif ($intent==='reconnect') {
        fit_user();
        if (empty($user['vp3_id'])) fit_fail(409,'Attach VP3 first.');
    } elseif ($user) {
        fit_fail(409,'Sign out before using a different VP3 account.');
    }
    fit_rate_limit('vp3',30);
    $state=bin2hex(random_bytes(32));
    $_SESSION['vp3_pending']=[
        'state'=>$state,'intent'=>$intent,'user'=>$user['id']??null,'expires'=>time()+600,
        'client'=>hash('sha256',$client['client_secret']),
    ];
    $url=FIT_VP3_ORIGIN.'/connected-site-authorize.php?'.http_build_query([
        'client_id'=>$client['client_id'],'redirect_uri'=>FIT_CALLBACK,'scope'=>FIT_VP3_SCOPE,
        'fitness_flow'=>'2','mode'=>$intent==='login'?'login':'connect','state'=>$state,
    ],'','&',PHP_QUERY_RFC3986);
    fit_ok(['url'=>$url]);
}
function fit_vp3_request(string $path, ?array $form=null, ?string $bearer=null,int $timeout=16): array
{
    $ch=curl_init(FIT_VP3_ORIGIN.$path);
    $headers=['Accept: application/json'];
    if ($bearer!==null) $headers[]='Authorization: Bearer '.$bearer;
    $out='';
    curl_setopt_array($ch,[
        CURLOPT_FOLLOWLOCATION=>false, CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,
        CURLOPT_SSL_VERIFYPEER=>true, CURLOPT_SSL_VERIFYHOST=>2,
        CURLOPT_CONNECTTIMEOUT=>min(6,$timeout), CURLOPT_TIMEOUT=>$timeout,
        CURLOPT_USERAGENT=>'VP3-Fitness/13', CURLOPT_HTTPHEADER=>$headers,
        CURLOPT_WRITEFUNCTION=>static function ($handle,string $chunk) use (&$out): int {
            if (strlen($out)+strlen($chunk)>32768) return 0;
            $out.=$chunk;
            return strlen($chunk);
        },
    ]);
    if ($form!==null) {
        curl_setopt($ch,CURLOPT_POST,true);
        curl_setopt($ch,CURLOPT_POSTFIELDS,http_build_query($form,'','&',PHP_QUERY_RFC3986));
    }
    $ok=curl_exec($ch);
    $status=curl_getinfo($ch,CURLINFO_RESPONSE_CODE);
    curl_close($ch);
    if (!$ok || $status!==200) throw new RuntimeException('VP3 handoff unavailable');
    $result=json_decode($out,true,12,JSON_THROW_ON_ERROR);
    if (!is_array($result)) throw new RuntimeException('Invalid VP3 response');
    return $result;
}
function fit_vp3_identify(array $client,string $code,callable $request): array
{
    $token=$request('/api/connected-site-token.php',$client+[
        'grant_type'=>'authorization_code','code'=>$code,'redirect_uri'=>FIT_CALLBACK,
    ]);
    $bearer=fit_text($token['access_token']??'');
    if (!preg_match('/^[0-9a-f]{64}$/D',$bearer) || ($token['token_type']??'')!=='Bearer' ||
        ($token['scope']??null)!==FIT_VP3_SCOPE) throw new RuntimeException('Invalid VP3 grant');
    $result=$request('/api/connected-site-me.php',null,$bearer);
    $me=$result['data']??[];
    $id=fit_text($me['id']??null);
    $email=strtolower(fit_text($me['email']??null));
    $name=fit_text($me['display_name']??null);
    if (($result['ok']??false)!==true || ($me['scopes']??null)!==[FIT_VP3_SCOPE] ||
        !preg_match('/^[1-9][0-9]{0,19}$/D',$id) || !filter_var($email,FILTER_VALIDATE_EMAIL) ||
        strlen($email)>254) throw new RuntimeException('Invalid VP3 identity');
    if (!preg_match('/^[^\x00-\x1f\x7f]{1,64}$/uD',$name)) $name='Fitness member';
    return ['id'=>$id,'email'=>$email,'name'=>$name];
}
function fit_vp3_complete(string $intent, ?array $user, array $me): string
{
    // An existing local email cannot authorize a new sign-in method.
    // Only the authorized VP3 subject identifies returning members.
    if ($intent==='attach' && $user && $user['vp3_id']===null) {
        $q=fit_db()->prepare('UPDATE fit_users SET vp3_id=?,version=version+1
            WHERE id=? AND version=? AND disabled=0 AND vp3_id IS NULL');
        try {
            $q->execute([$me['id'],$user['id'],$user['version']]);
        } catch (PDOException $e) {
            if (!fit_duplicate($e)) throw $e;
            return 'conflict';
        }
        if (!$q->rowCount()) return 'conflict';
        $updated=fit_row('SELECT * FROM fit_users WHERE id=? AND disabled=0',[$user['id']]);
        if (!$updated) return 'failed';
        fit_rotate($updated);
        return 'linked';
    }
    if ($intent==='reconnect' && $user && !empty($user['vp3_id'])) {
        if ((string)$user['vp3_id']!==$me['id']) return 'mismatch';
        return 'reconnected';
    }
    if ($intent!=='login' || $user) return 'conflict';
    $row=fit_row('SELECT * FROM fit_users WHERE vp3_id=?',[$me['id']]);
    if (!$row) {
        $q=fit_db()->prepare('INSERT INTO fit_users(id,vp3_id,email,name,mode,created,last_login) VALUES (?,?,?,?,?,?,?)');
        try {
            $q->execute([bin2hex(random_bytes(16)),$me['id'],$me['email'],$me['name'],'workout',time(),time()]);
        } catch (PDOException $e) {
            if (!fit_duplicate($e)) throw $e;
        }
        $row=fit_row('SELECT * FROM fit_users WHERE vp3_id=?',[$me['id']]);
        if (!$row) return 'existing';
    }
    if ($row['disabled']) return 'failed';
    fit_sign_in($row);
    return 'signed-in';
}
function fit_vp3_callback(callable $request): string
{
    $pending=$_SESSION['vp3_pending']??null;
    if (!$pending || $pending['expires']<time() ||
        !hash_equals($pending['state'],fit_text($_GET['state']??null))) return 'expired';
    unset($_SESSION['vp3_pending']);
    if (isset($_GET['error'])) return 'denied';
    $code=fit_text($_GET['code']??null);
    $client=fit_vp3_client();
    $user=fit_current();
    if (!$client || ($user['id']??null)!==$pending['user'] ||
        !hash_equals($pending['client'],hash('sha256',$client['client_secret'])) ||
        !preg_match('/^[0-9a-f]{64}$/D',$code)) return 'expired';
    $me=fit_vp3_identify($client,$code,$request);
    $status=fit_vp3_complete($pending['intent'],$user,$me);
    if (!in_array($status,['signed-in','linked','reconnected'],true)) return $status;
    // Only confirm a grant after binding the same subject to a local member.
    // An older VP3 installation must not interrupt a successful sign-in.
    require_once __DIR__.'/fitness-reports.php';
    try {
        $reply=fit_report_remote($client['client_secret'],(int)$me['id'],'confirm',
            ['proof'=>hash('sha256',$code)],$request);
        return match ($reply['state']??'') {
            'linked'=>$status, 'activated'=>'activated', 'linked-review'=>'linked-review',
            default=>'linked-pending'
        };
    } catch (Throwable $e) {return 'linked-pending';}
}
if (!defined('FITNESS_API')) {
    define('FITNESS_API',true);
    require __DIR__.'/fitness-auth.php';
    try {
        fit_boot();
        $result=$_SERVER['REQUEST_METHOD']==='GET'?fit_vp3_callback('fit_vp3_request'):'failed';
    } catch (Throwable $e) {
        $result='failed';
    }
    header('Location: /?vp3='.rawurlencode($result),true,303);
    exit;
}
