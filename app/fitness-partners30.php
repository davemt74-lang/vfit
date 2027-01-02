<?php
declare(strict_types=1);
if (!defined('FITNESS_API')) { http_response_code(404); exit; }

// This link is separate from camera, coaching and booking invites. It can
// deliver one temporary proposal. Only its recipient may write their journal.
function fit_partner_defs30(bool $mysql=true):array
{
    $id=$mysql?'CHAR(32) CHARACTER SET ascii COLLATE ascii_bin':'TEXT';
    $key=$mysql?'CHAR(64) CHARACTER SET ascii COLLATE ascii_bin':'TEXT';
    $indexes=$mysql?'KEY partner_expiry(expires), KEY partner_inbox(recipient,expires),':'';
    return ['fit_partners30'=>"
        ref $key PRIMARY KEY, ticket $id NOT NULL UNIQUE, invite $key UNIQUE,
        owner $id NOT NULL, owner_version BIGINT NOT NULL, mode VARCHAR(8) NOT NULL,
        recipient $id, recipient_version BIGINT, phase VARCHAR(12) NOT NULL,
        started BIGINT NOT NULL, expires BIGINT NOT NULL, proposal TEXT,
        $indexes
        FOREIGN KEY(owner) REFERENCES fit_users(id) ON DELETE CASCADE,
        FOREIGN KEY(recipient) REFERENCES fit_users(id) ON DELETE CASCADE"];
}

function fit_partner_prepare30(PDO $db):void
{
    $mysql=fit_mysql();
    if ($mysql && in_array('fit_partners30',$db->query("SHOW TABLES LIKE 'fit_partners30'")->fetchAll(PDO::FETCH_COLUMN),true)) return;
    $columns=fit_partner_defs30($mysql)['fit_partners30'];
    $engine=$mysql?' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci':'';
    $db->exec("CREATE TABLE IF NOT EXISTS fit_partners30 ($columns)$engine");
    if (!$mysql) $db->exec('CREATE INDEX IF NOT EXISTS partner_expiry ON fit_partners30(expires);
        CREATE INDEX IF NOT EXISTS partner_outbox ON fit_partners30(owner,expires);
        CREATE INDEX IF NOT EXISTS partner_inbox ON fit_partners30(recipient,expires)');
}

function fit_partner_code30(string $ticket):string
{
    return strtoupper(substr(hash_hmac('sha256','partner-invite/v1/'.$ticket,fit_key()),0,12));
}

// A stale login, removed member or revoked Coach permission cannot authorize
// a pending result. Once saved, each personal record stands on its own.
function fit_partner_valid30(array $row,string $lock):bool
{
    if ($row['expires']<=time()) return false;
    $host=fit_row('SELECT u.*,r.member_role FROM fit_users u LEFT JOIN fit_member_roles r ON r.user_id=u.id
        WHERE u.id=? AND u.disabled=0 AND u.version=?'.$lock,[$row['owner'],$row['owner_version']]);
    if (!$host || !in_array($row['mode'],fit_role_modes(fit_role($host)),true)) return false;
    return !$row['recipient'] || (bool)fit_row('SELECT id FROM fit_users WHERE id=? AND version=? AND disabled=0'.$lock,
        [$row['recipient'],$row['recipient_version']]);
}

function fit_partner_status30(array $row,bool $recipient=false):array
{
    $phase=$row['phase'];
    $out=['state'=>$phase,'id'=>$row['ticket'],'expires'=>(int)$row['expires']];
    if ($phase==='invited' && !$recipient) $out['code']=fit_partner_code30($row['ticket']);
    if ($phase==='confirm') $out['match']=strtoupper(substr(hash_hmac('sha256','partner-match/v1/'.$row['ticket'],fit_key()),0,6));
    if ($phase==='joined'&&!empty($row['proposal'])) $out['learn32']=true;
    if ($recipient) {
        $out+=['mode'=>$row['mode'],'started'=>(int)$row['started']];
        if ($phase==='pending') {
            $proposal=json_decode(fit_open($row['proposal']),true,8,JSON_THROW_ON_ERROR);
            if ($proposal['ticket']!==$row['ticket']||$proposal['recipient']!==$row['recipient']) {
                throw new RuntimeException('Invalid workout proposal');
            }
            $out+=['seconds'=>$proposal['seconds'],'reps'=>$proposal['reps']];
            if (!empty($proposal['cues32'])) $out['cues32']=$proposal['cues32'];
        }
    }
    return $out;
}

// Append in the very same transaction that consumes approval. This advances
// the normal optimistic journal version, including for other signed-in tabs.
// No shared stats, account links, camera or booking details enter the row.
function fit_partner_save30(PDO $db,array $row,int $reps,string $activity,string $lock):string
{
    $owner=$row['recipient'];
    $item=fit_partner_status30($row,true);
    $seconds=$item['seconds'];
    // Retain a reviewed rep even when the active-time estimate rounds to zero.
    // Never fabricate seconds or estimate energy for a count-only result.
    if ($seconds<=0 && ($reps===0 || $activity!=='none')) {
        fit_fail(422,'Review the rep count without calories or decline the empty result.');
    }
    $key='vp3.fitness.r4.sessions';
    $id='p30-'.substr(hash_hmac('sha256','partner-own/v1/'.$owner.'/'.$row['ticket'],fit_key()),0,32);
    $journal=fit_row('SELECT version,content FROM fitness_journal WHERE owner=? AND collection=?'.$lock,[$owner,$key]);
    $records=$journal?json_decode(fit_open($journal['content']),true,64,JSON_THROW_ON_ERROR):[];
    if (count($records)>=10000) fit_fail(413,'Export and shorten your workout history first.');
    foreach ($records as $existing) if ($existing['id']===$id) fit_fail(409,'Already in your history.');
    $zero=array_fill(0,24,0);
    $entry=['id'=>$id,'workspace'=>'workout','start'=>$item['started']*1000,'kind'=>1,
        'total'=>$seconds,'plan'=>'Partner workout','goals'=>[],'active'=>$zero,'sustained'=>$zero,'longest'=>$zero,
        'moves'=>[['Partner movement',$seconds]],'snapshot'=>false,'partner30'=>true,'reps30'=>$reps];
    if ($activity!=='none') {
        // Same gross estimate as Voice & calories. Never borrow the host's
        // profile, substitute a default weight or infer effort from comparison.
        $met=['ball'=>2.8,'light'=>2.8,'moderate'=>3.8,'stretch'=>2.3,'yoga'=>2.3];
        if (!isset($met[$activity])) fit_fail(422,'Choose an activity for your estimate.');
        $profile=fit_row('SELECT profile FROM fit_body WHERE owner=?'.$lock,[$owner]);
        $mass=$profile?(json_decode(body_unpack('profile/'.$owner,$profile['profile']),true,16,JSON_THROW_ON_ERROR)['mass']??null):null;
        if (!is_numeric($mass)||$mass<20||$mass>400) fit_fail(422,'Set your weight in My body or choose no estimate.');
        $entry['energy']=[[0,round($met[$activity]*$mass*$seconds/3.6)/1000,$activity]];
    }
    array_unshift($records,$entry);
    usort($records,static fn($a,$b)=>$b['start']<=>$a['start']);
    $payload=json_encode($records,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR);
    if (strlen($payload)>1536*1024) fit_fail(413,'Export and shorten your workout history first.');
    if ($journal) {
        $q=$db->prepare('UPDATE fitness_journal SET version=version+1,content=?,modified=? WHERE owner=? AND collection=? AND version=?');
        $q->execute([fit_seal($payload),time(),$owner,$key,$journal['version']]);
        if ($q->rowCount()!==1) fit_fail(409,'Sync your workouts and approve again.');
    } else {
        $db->prepare('INSERT INTO fitness_journal(owner,collection,version,content,modified) VALUES(?,?,1,?,?)')
           ->execute([$owner,$key,fit_seal($payload),time()]);
    }
    return $id;
}

function fit_partner_action30(PDO $db,string $action,array $data,string $lock):array
{
    $user=fit_current();
    if (!$user || $data['account']!==$user['id']) fit_fail(409,'The active account changed.');
    $owner=$user['id'];
    $now=time();
    $ticket=$data['id']??'';
    if ($action==='inbox') {
        $q=$db->prepare("SELECT * FROM fit_partners30 WHERE recipient=? AND expires>? AND phase IN ('confirm','joined','pending')
            ORDER BY started DESC LIMIT 50");
        $q->execute([$owner,$now]);
        $items=[];
        foreach ($q->fetchAll() as $row) if (fit_partner_valid30($row,'')) $items[]=fit_partner_status30($row,true);
        // An owner can still withdraw after closing the studio. Do not
        // project invite secrets, partner identity or proposed measurements.
        $q=$db->prepare("SELECT * FROM fit_partners30 WHERE owner=? AND expires>? AND phase IN ('invited','confirm','joined','pending')
            ORDER BY started DESC LIMIT 50");
        $q->execute([$owner,$now]);
        $sent=[];
        foreach ($q->fetchAll() as $row) if (fit_partner_valid30($row,'')) {
            $sent[]=['state'=>$row['phase'],'id'=>$row['ticket'],'started'=>(int)$row['started']];
        }
        return ['items'=>$items,'sent'=>$sent];
    }
    if ($action==='join') {
        $code=strtoupper(fit_text($data['code']??''));
        if (!preg_match('/^[0-9A-F]{12}$/D',$code) || ($data['consent']??null)!==true) fit_fail(422,'Check the code and confirm your role.');
        $row=fit_row("SELECT * FROM fit_partners30 WHERE invite=? AND phase='invited'".$lock,[hash('sha256',$code)]);
        if (!$row || $row['owner']===$owner || !fit_partner_valid30($row,$lock)) fit_fail(404,'That invitation is unavailable.');
        // A separate, unchecked choice on B's device permits a short-lived
        // review proposal. It never authorizes learning, sync or a report.
        $permission=($data['learn32']??false)===true
            ?fit_seal('rep-review/'.$row['ticket'].'/'.$owner):null;
        $db->prepare("UPDATE fit_partners30 SET recipient=?,recipient_version=?,phase='confirm',invite=NULL,proposal=? WHERE ticket=?")
           ->execute([$owner,$user['version'],$permission,$row['ticket']]);
        $row['phase']='confirm';
        return fit_partner_status30($row,true);
    }
    $recipient=in_array($action,['approve','decline'],true);
    if ($action==='cancel') {
        $row=fit_row('SELECT * FROM fit_partners30 WHERE ticket=? AND owner=?'.$lock,[$ticket,$owner]);
        if (!$row) fit_fail(404,'Workout unavailable.');
        $action='revoke';
    } elseif ($recipient) {
        $row=fit_row('SELECT * FROM fit_partners30 WHERE ticket=? AND recipient=?'.$lock,[$ticket,$owner]);
        if (!$row) fit_fail(404,'Workout unavailable.');
    } else {
        $mode=$data['mode']??'';
        if (!in_array($mode,['workout','coach'],true) || !in_array($mode,fit_role_modes(fit_role($user)),true)) {
            fit_fail(403,'Choose an available workout mode.');
        }
        $ref=hash_hmac('sha256','partner-session/v1/'.$owner.'/'.$data['session'],fit_key());
        $row=fit_row('SELECT * FROM fit_partners30 WHERE ref=? AND owner=?'.$lock,[$ref,$owner]);
        if ($row && $row['mode']!==$mode) fit_fail(409,'Reopen the original workout mode.');
        if ($action==='invite' && !$row) {
            $new=bin2hex(random_bytes(16));
            $db->prepare("INSERT INTO fit_partners30(ref,ticket,invite,owner,owner_version,mode,phase,started,expires)
                VALUES(?,?,?,?,?,?,'invited',?,?)")->execute([$ref,$new,hash('sha256',fit_partner_code30($new)),$owner,$user['version'],$mode,$now,$now+600]);
            return fit_partner_status30(['ticket'=>$new,'phase'=>'invited','expires'=>$now+600]);
        }
        if (!$row && $action==='host') return ['state'=>'guest'];
        if (!$row || (!in_array($action,['host','invite'],true) && $row['ticket']!==$ticket)) fit_fail(409,'Recheck the current invitation.');
    }
    if (!fit_partner_valid30($row,$lock)) {
        if ($action==='host') return ['state'=>'revoked'];
        fit_fail(409,'Workout expired or permission changed. Start a new partner session.');
    }
    $phase=$row['phase'];
    if (in_array($action,['host','invite'],true)) return fit_partner_status30($row);
    if ($action==='confirm' && $phase==='confirm' && ($data['match']??null)===fit_partner_status30($row)['match']) {
        $phase='joined';
        $row['started']=$now;
        $row['expires']=$now+43200;
    } elseif ($action==='finish' && $phase==='joined') {
        $seconds=$data['seconds']??null;
        $reps=$data['reps']??null;
        if ((!is_int($seconds)&&!is_float($seconds)) || !is_finite($seconds) || $seconds<0 || $seconds>43200 ||
            !is_int($reps) || $reps<0 || $reps>1200) fit_fail(422,'Check active time and completed repetitions.');
        $cues=$data['cues32']??[];
        if (isset($data['cues32'])) {
            require_once __DIR__.'/fitness-learning32.php';
            if (empty($row['proposal'])||fit_open($row['proposal'])!=='rep-review/'.$ticket.'/'.$row['recipient']) {
                fit_fail(403,'The partner did not request rep review.');
            }
            if (!learn32_list($cues,min(12,$reps))) fit_fail(422,'Check the examples for review.');
            foreach ($cues as $cue) {
                if (!learn32_fields($cue,['drill','range','tempo','side','station'])||!learn32_cue($cue)) {
                    fit_fail(422,'Check the example for review.');
                }
            }
        }
        $seconds=round($seconds,3);
        $phase=$seconds>0 || $reps>0?'pending':'empty';
        $row['expires']=$now+172800;
        if ($phase==='pending') $row['proposal']=fit_seal(json_encode(['ticket'=>$ticket,'recipient'=>$row['recipient'],
            'seconds'=>$seconds,'reps'=>$reps,'cues32'=>$cues],JSON_THROW_ON_ERROR));
    } elseif ($action==='approve' && $phase==='pending') {
        $reps=$data['reps']??null;
        if (($data['consent']??null)!==true || !is_int($reps) || $reps<0 || $reps>1200) fit_fail(422,'Confirm your repetitions and destination.');
        $id=fit_partner_save30($db,$row,$reps,fit_text($data['activity']??''),$lock);
        // Only B receives their own new journal reference on first approval.
        if (!empty(fit_partner_status30($row,true)['cues32'])) $personal=$id;
        $phase='saved';
    } elseif (in_array($action,['decline','revoke'],true) && in_array($phase,['invited','confirm','joined','pending'],true)) {
        $phase=$recipient?'declined':'revoked';
    } elseif (($action==='finish' && in_array($phase,['pending','empty','saved'],true)) ||
        ($action==='approve' && $phase==='saved') || ($action==='confirm' && $phase==='joined') ||
        ($action==='decline' && $phase==='declined') || ($action==='revoke' && $phase==='revoked')) {
        return fit_partner_status30($row,$recipient);
    } else fit_fail(409,'The partner status changed. Refresh before continuing.');
    $row['phase']=$phase;
    if (in_array($phase,['saved','revoked','declined','empty'],true)) {
        $row['proposal']=null;
        $row['expires']=$now+172800;
    }
    $db->prepare('UPDATE fit_partners30 SET phase=?,started=?,expires=?,proposal=?,invite=NULL WHERE ticket=?')
       ->execute([$phase,$row['started'],$row['expires'],$row['proposal'],$ticket]);
    return fit_partner_status30($row,$recipient)+(isset($personal)?['workout32'=>$personal]:[]);
}

function fitness_partners30(string $action,array $data):never
{
    $action=substr($action,strlen('partners30-'));
    $host=['mode','session'];
    $fields=match ($action) {
        'inbox'=>[], 'join'=>['code','consent','learn32'], 'host','invite'=>$host,
        'confirm'=>[...$host,'id','match'], 'finish'=>[...$host,'id','seconds','reps','cues32'],
        'revoke'=>[...$host,'id'], 'decline','cancel'=>['id'], 'approve'=>['id','consent','reps','activity'],
        default=>fit_fail(404,'Unknown partner operation.')
    };
    if (array_diff(array_keys($data),['account',...$fields])) fit_fail(422,'Unexpected partner data.');
    $user=fit_user();
    if (($data['account']??null)!==$user['id']) fit_fail(409,'The active account changed.');
    foreach (['id','session'] as $field) if (in_array($field,$fields,true) &&
        (!is_string($data[$field]??null)||!preg_match('/^[a-f0-9]{32}$/D',$data[$field]))) {
        fit_fail(422,'Check your workout invitation.');
    }
    if (in_array($action,['join','invite'],true)) fit_rate_limit('partner30-'.$action,30,600,$user['id']);
    $db=fit_db();
    $mysql=fit_mysql();
    fit_partner_prepare30($db);
    if ($action==='approve') {
        require_once __DIR__.'/fitness-body.php';
        body_tables($db);
        if (!$mysql) $db->exec('CREATE TABLE IF NOT EXISTS fitness_journal (
            owner TEXT NOT NULL, collection TEXT NOT NULL, version INTEGER NOT NULL,
            content TEXT NOT NULL, modified INTEGER NOT NULL, PRIMARY KEY(owner,collection))');
    }
    if ($action==='inbox' && fit_row('SELECT 1 FROM fit_partners30 WHERE expires<=? LIMIT 1',[time()])) {
        $db->prepare('DELETE FROM fit_partners30 WHERE expires<=?')->execute([time()]);
    }
    if (in_array($action,['host','inbox'],true)) fit_ok(fit_partner_action30($db,$action,$data,''));
    // Serialize consent, withdrawal and the one journal write. A failed
    // request exits without COMMIT, so a retry can safely finish approval.
    if ($mysql) {
        // A waiting approval must read the winning phase after acquiring
        // its row lock. The preceding login read must not pin an old snapshot.
        $db->exec('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
        $db->beginTransaction();
    } else $db->exec('BEGIN IMMEDIATE');
    try {
        if ($action==='invite') $db->prepare('DELETE FROM fit_partners30 WHERE expires<=?')->execute([time()]);
        $out=fit_partner_action30($db,$action,$data,$mysql?' FOR UPDATE':'');
        $mysql?$db->commit():$db->exec('COMMIT');
    } catch (Throwable $e) {
        if ($mysql) { if ($db->inTransaction()) $db->rollBack(); }
        else $db->exec('ROLLBACK');
        if ($e instanceof PDOException && fit_duplicate($e)) fit_fail(409,'The workout changed. Refresh and try again.');
        throw $e;
    }
    fit_ok($out);
}
