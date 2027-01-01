<?php
declare(strict_types=1);
if (!defined('FITNESS_API')) { http_response_code(404);exit; }

// Short-lived video signalling. The optional motion relay stores only the latest encrypted packet. Media and the tracking status channel use a
// direct WebRTC connection. A phone receives no desktop session credentials.
function fitness_phone(string $action,array $data): never {
    $desktopKey=$owner=hash_hmac('sha256','phone-host:'.session_id().':'.$_SESSION['csrf'],fit_key());
    // Retain the existing owner for main-camera and guest calls. Each desktop
    // can have one extra video invitation without replacing its main session.
    $side=($data['slot']??'main')==='side';
    if (array_key_exists('slot',$data) && (!in_array($data['slot'],['main','side'],true) ||
        !in_array($action,['phone-new','phone-poll','phone-close'],true))) fit_fail(422,'Invalid camera slot.');
    if ($side) $owner=hash_hmac('sha256','phone-side31:'.$desktopKey,fit_key());
    session_write_close();
    $db=fit_db();
    $now=time();
    if (!fit_mysql()) $db->exec("CREATE TABLE IF NOT EXISTS fit_pair17(
      id TEXT PRIMARY KEY,owner TEXT NOT NULL,invite TEXT NOT NULL,expires INTEGER NOT NULL,
      offer TEXT NOT NULL,answer TEXT,guest TEXT,code TEXT,motion INTEGER DEFAULT 0,approved INTEGER DEFAULT 0,seen INTEGER DEFAULT 0,seq INTEGER DEFAULT 0,packet TEXT
    );CREATE INDEX IF NOT EXISTS fit_pair17_time ON fit_pair17(expires)");
    $run=static function(string $sql,array $args)use($db):int{
        $stmt=$db->prepare($sql);$stmt->execute($args);return $stmt->rowCount();
    };
    $sdp=static function($x):string{
        if ($x==='pose17')return $x;
        if (!is_string($x)||strlen($x)>45000||!str_starts_with($x,"v=0\r\n")||
            !str_contains($x,"\nm=video ")||preg_match('/^m=(?!video |application )/m',$x)||
            substr_count($x,"\nm=video ")!==1||!str_contains($x,'a=fingerprint:')) {
            fit_fail(422,'A video-only connection is required.');
        }
        return $x;
    };
    $seal=static fn($id,$type,$v)=>fit_seal('phone17/'. $id .'/'. $type .'/'.$v);
    $read=static function($id,$type,$box) {
        $v=fit_open($box);$prefix='phone17/'.$id.'/'.$type.'/';
        if(!str_starts_with($v,$prefix))fit_fail(409,'This connection expired.');
        return substr($v,strlen($prefix));
    };
    if ($action==='phone-new') {
        fit_rate_limit('phone-new',35,600);
        $id=bin2hex(random_bytes(12));$key=bin2hex(random_bytes(24));
        $offer=$sdp($data['offer']??null);
        if ($side && $offer==='pose17') fit_fail(422,'A second angle requires direct video.');
        $run('DELETE FROM fit_pair17 WHERE expires<=? OR owner=?',[$now,$owner]);
        $run('INSERT INTO fit_pair17(id,owner,invite,expires,offer,motion) VALUES(?,?,?,?,?,?)',
            [$id,$owner,hash('sha256',$key),$now+150,$seal($id,'offer',$offer),(int)($offer==='pose17')]);
        fit_ok(['id'=>$id,'invite'=>$key,'ttl'=>150]);
    }
    $id=fit_text($data['id']??null);
    if (!preg_match('/^[a-f0-9]{24}$/D',$id))fit_fail(404,'Invalid camera link.');
    $row=fit_row('SELECT * FROM fit_pair17 WHERE id=?',[$id]);
    if (!$row || (int)$row['expires']<=$now) {
        if ($row) $run('DELETE FROM fit_pair17 WHERE id=? AND expires<=?',[$id,$now]);
        fit_fail(410,'Pairing ended. Scan a new QR code.');
    }
    if (in_array($action,['phone-accept','phone-status','phone-send','phone-receive'],true)) {
        $desktop=$action==='phone-accept'||$action==='phone-receive';
        if (!$row['motion']||!$row['guest']||!hash_equals($row[$desktop?'owner':'guest'],$owner))
            fit_fail(403,'Use the paired device.');
        if ($action==='phone-accept'){
            if (!hash_equals((string)$row['code'],fit_text($data['code']??null)))fit_fail(403,'Codes differ. Pair again.');
            if (!$run("UPDATE fit_pair17 SET approved=1,expires=?,seen=?,answer='',code='' WHERE id=? AND approved=0 AND expires>?",[$now+7200,$now,$id,$now]))
                fit_fail(410,'This invitation is no longer valid.');
            fit_ok();
        }
        if ($action==='phone-status')fit_ok(['accepted'=>(bool)$row['approved']]);
        if (!$row['approved'])fit_fail(409,'Confirm the phone on the desktop first.');
        if ((int)$row['seen']+25<$now) {
            $run('DELETE FROM fit_pair17 WHERE id=? AND seen<?',[$id,$now-25]);
            fit_fail(410,'Connection idle. Pair again.');
        }
        if ($action==='phone-send'){
            $seq=$data['seq']??null;$packet=$data['packet']??null;
            if (!is_int($seq)||$seq<1||$seq>100000||!is_string($packet)||strlen($packet)>12288||
                strlen($packet)<45||!preg_match('/^[A-Za-z0-9+\/]+=*$/D',$packet))
                fit_fail(422,'Invalid motion sample.');
            if (!$run("UPDATE fit_pair17 SET seq=?,packet=? WHERE id=? AND seq<? AND approved=1",[$seq,$packet,$id,$seq]))
                fit_fail(409,'Motion session expired. Pair again.');
            fit_ok();
        }
        if ($now>=(int)$row['seen']+5) $run('UPDATE fit_pair17 SET seen=? WHERE id=?',[$now,$id]);
        $new=(int)$row['seq']>(int)($data['after']??0);
        fit_ok(['seq'=>(int)$row['seq'],'packet'=>$new?$row['packet']:null]);
    }
    if ($action==='phone-close'||$action==='phone-poll'){
        if(!hash_equals($row['owner'],$owner))fit_fail(403,'Open this request on the original desktop.');
        if ($action==='phone-close') {
            $run('DELETE FROM fit_pair17 WHERE id=? AND owner=?',[$id,$owner]);fit_ok();
        }
        // Before approval only the owner can see a brief, fixed progress label.
        if (!$row['answer'])fit_ok(['waiting'=>true,'stage'=>$row['guest']?'':($row['packet']??'')]);
        // Detect a second link from the same guest browser without disclosing
        // guest identifiers. This value can only be compared in this desktop session.
        $answer=['answer'=>$read($id,'answer',$row['answer']),'code'=>$row['code']];
        if (!$row['motion']) $answer['sourceTag']=hash_hmac('sha256','phone-source31:'.$desktopKey.':'.$row['guest'],fit_key());
        fit_ok($answer);
    }
    if ($action==='phone-cancel'){
        if(!$row['guest']||!hash_equals($row['guest'],$owner))fit_fail(403,'This is not the linked phone.');
        $run('DELETE FROM fit_pair17 WHERE id=? AND guest=?',[$id,$owner]);fit_ok();
    }
    if ($action==='phone-progress')fit_rate_limit('phone-progress',120,600);
    else fit_rate_limit('phone-invite',90,600);
    $invite=hash('sha256',fit_text($data['invite']??null));
    if (!hash_equals($row['invite'],$invite)||$row['guest'])fit_fail(410,'Invalid or used link. Scan a new QR code.');
    // Reuse the empty relay fields only until the one-time invitation is claimed.
    // A scan does not authorize a phone, consume the link or extend the deadline.
    if ($action==='phone-offer'){
        $run("UPDATE fit_pair17 SET packet='opened',seq=0 WHERE id=? AND guest IS NULL AND invite=? AND expires>?",[$id,$invite,$now]);
        fit_ok(['offer'=>$read($id,'offer',$row['offer']),'remaining'=>max(1,(int)$row['expires']-$now)]);
    }
    if ($action==='phone-progress'){
        $stage=$data['stage']??'';
        $step=$data['step']??0;
        if (!is_int($step)||$step<1||$step>1000||
            !in_array($stage,['permission','preview','denied','sharing','error','closed'],true))
            fit_fail(422,'Invalid phone status.');
        $run('UPDATE fit_pair17 SET packet=?,seq=? WHERE id=? AND guest IS NULL AND invite=? AND expires>? AND seq<?',
            [$stage,$step,$id,$invite,$now,$step]);
        fit_ok();
    }
    if ($action==='phone-join'){
        $answer=$sdp($data['answer']??null);
        if (($answer==='pose17')!==(bool)$row['motion'])fit_fail(422,'Invalid sharing mode.');
        $code=(string)random_int(100000,999999);
        $n=$run("UPDATE fit_pair17 SET guest=?,answer=?,code=?,offer='',invite='',seq=0,packet=NULL WHERE id=? AND guest IS NULL AND expires>? AND invite=?",
            [$owner,$seal($id,'answer',$answer),$code,$id,$now,$invite]);
        if (!$n)fit_fail(410,'Link already used. Scan a new QR code.');
        fit_ok(['code'=>$code,'remaining'=>max(1,(int)$row['expires']-$now)]);
    }
    fit_fail(404,'Unknown phone request.');
}
