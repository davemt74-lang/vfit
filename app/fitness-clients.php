<?php
declare(strict_types=1);
if (!defined('FITNESS_API')) { http_response_code(404); exit; }
require_once __DIR__.'/fitness-schedule.php';

// The client relationship is scoped to one coach. Guests are identified only by
// the booking they made. A matching email address never grants account access.
function fit_clients_definitions(bool $mysql=true): array
{
    $id=$mysql?'CHAR(32) CHARACTER SET ascii COLLATE ascii_bin':'TEXT';
    $sealed=$mysql?'MEDIUMTEXT CHARACTER SET ascii COLLATE ascii_bin':'TEXT';
    $roster=$mysql?', INDEX clients_roster (coach_id,archived,created), INDEX clients_member (owner,created)':'';
    $history=$mysql?', INDEX clients_history (client_id,started)':'';
    return [
        'fit_clients'=>"
            id $id NOT NULL PRIMARY KEY, coach_id $id NOT NULL, owner $id NULL,
            source_id $id NOT NULL UNIQUE, created BIGINT NOT NULL,
            archived INT NOT NULL DEFAULT 0, version INT NOT NULL, sealed $sealed NOT NULL,
            UNIQUE (coach_id,owner),
            FOREIGN KEY (coach_id) REFERENCES fit_users (id) ON DELETE CASCADE,
            FOREIGN KEY (owner) REFERENCES fit_users (id) ON DELETE CASCADE $roster",
        'fit_client_sessions'=>"
            id $id NOT NULL PRIMARY KEY, client_id $id NOT NULL, booking_id $id NULL UNIQUE,
            creation_token $id NOT NULL, started BIGINT NOT NULL, version INT NOT NULL,
            sealed $sealed NOT NULL, UNIQUE (client_id,creation_token),
            FOREIGN KEY (client_id) REFERENCES fit_clients (id) ON DELETE CASCADE $history"
    ];
}

function fit_clients_prepare(PDO $db): void
{
    $mysql=fit_mysql();
    $tables=fit_clients_definitions($mysql);
    if ($mysql) {
        $found=$db->query("SHOW TABLES LIKE 'fit_client%'")->fetchAll(PDO::FETCH_COLUMN);
        $tables=array_diff_key($tables,array_flip($found));
    }
    foreach ($tables as $table=>$definition) {
        $engine=$mysql?' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci':'';
        $db->exec("CREATE TABLE IF NOT EXISTS $table ($definition)$engine");
    }
    if (!$mysql) {
        $db->exec('CREATE INDEX IF NOT EXISTS clients_roster ON fit_clients(coach_id,archived,created)');
        $db->exec('CREATE INDEX IF NOT EXISTS clients_member ON fit_clients(owner,created)');
        $db->exec('CREATE INDEX IF NOT EXISTS clients_history ON fit_client_sessions(client_id,started)');
    }
}

function fit_clients_title(mixed $value,string $label): string
{
    $title=fit_shop_text($value,100,$label);
    if ($title==='') fit_fail(422,"$label is required.");
    return $title;
}

function fit_clients_workout(array $data): array
{
    $start=$data['start']??null;
    if (!is_int($start) || $start<946684800 || $start>time()) fit_fail(422,'Use a past session date from 2000 onward.');
    $minutes=fit_schedule_int($data['minutes']??null,1,480,'Minutes');
    $rows=$data['exercises']??[];
    if (!is_array($rows) || !array_is_list($rows) || count($rows)>50) fit_fail(422,'Include up to 50 exercises.');
    $exercises=[];
    foreach ($rows as $row) {
        if (!is_array($row)) fit_fail(422,'Check the exercise entries.');
        $weight=$row['weight']??0;
        if ((!is_int($weight) && !is_float($weight)) || $weight<0 || $weight>5000 || round($weight,2)!=(float)$weight) {
            fit_fail(422,'Enter 0 to 5,000 lb with up to two decimal places.');
        }
        $exercises[]=[
            'name'=>fit_clients_title($row['name']??null,'Exercise name'),
            'sets'=>fit_schedule_int($row['sets']??0,0,100,'Sets'),
            'reps'=>fit_schedule_int($row['reps']??0,0,1000,'Reps per set'),
            'weight'=>$weight,
            'seconds'=>fit_schedule_int($row['seconds']??0,0,$minutes*60,'Active seconds')
        ];
    }
    $booking=$data['bookingId']??'';
    return [
        'bookingId'=>$booking===''?'':fit_schedule_id($booking),'start'=>$start,'minutes'=>$minutes,
        'title'=>fit_clients_title($data['title']??null,'Workout title'),
        'exercises'=>$exercises,'effort'=>fit_schedule_int($data['effort']??null,1,10,'Effort'),
        'notes'=>fit_shop_text($data['notes']??'',4000,'Private note'),
        'shared'=>fit_shop_text($data['shared']??'',4000,'Shared note')
    ];
}

function fit_clients_pack(array $record): string
{
    return fit_seal(json_encode($record,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE));
}

// Verify the encrypted record belongs to the relationship selected by SQL.
function fit_clients_profile(array $row,bool $member=false): array
{
    $client=json_decode(fit_open($row['sealed']),true,12,JSON_THROW_ON_ERROR);
    if ($client['id']!==$row['id'] || $client['owner']!==$row['owner'] ||
        $client['coachId']!==$row['coach_id'] || $client['source']!==$row['source_id']) {
        throw new RuntimeException('Client relationship mismatch');
    }
    unset($client['source']);
    $client['version']=(int)$row['version'];
    $client['archived']=(bool)$row['archived'];
    if ($member) return array_intersect_key($client,array_flip(['id','name','coachId','coachName','created','archived','stats']));
    return $client;
}

function fit_clients_session(array $row,bool $member=false): array
{
    $session=json_decode(fit_open($row['sealed']),true,12,JSON_THROW_ON_ERROR);
    if ($session['id']!==$row['id'] || $session['clientId']!==$row['client_id'] ||
        $session['bookingId']!==($row['booking_id']??'') || $session['start']!==(int)$row['started']) {
        throw new RuntimeException('Session relationship mismatch');
    }
    $session['version']=(int)$row['version'];
    if ($member) return array_intersect_key($session,array_flip(
        ['id','clientId','bookingId','start','minutes','title','exercises','effort','shared']));
    return $session;
}

function fit_clients_history(string $clientId,bool $member=false): array
{
    $query=fit_db()->prepare('SELECT * FROM fit_client_sessions WHERE client_id=? ORDER BY started DESC,id DESC');
    $query->execute([$clientId]);
    $sessions=[];
    while ($row=$query->fetch()) $sessions[]=fit_clients_session($row,$member);
    return $sessions;
}

function fit_clients_roster(string $userId,bool $member,array $data): never
{
    if ($member) {
        // Read the saved totals and sessions from the same snapshot.
        fit_db()->beginTransaction();
        $query=fit_db()->prepare('SELECT * FROM fit_clients WHERE owner=? ORDER BY created DESC,id DESC');
        $query->execute([$userId]);
    } else {
        $archived=$data['archived']??false;
        if (!is_bool($archived)) fit_fail(422,'Choose active or archived clients.');
        $query=fit_db()->prepare('SELECT * FROM fit_clients WHERE coach_id=? AND archived=? ORDER BY created DESC,id DESC');
        $query->execute([$userId,(int)$archived]);
    }
    $rows=[];
    foreach ($query->fetchAll() as $row) {
        $client=fit_clients_profile($row,$member);
        $rows[]=$member?['client'=>$client,'sessions'=>fit_clients_history($client['id'],true)]:$client;
    }
    if ($member) fit_db()->commit();
    fit_ok(['rows'=>$rows]);
}

function fit_clients_abort(int $status,string $message): never
{
    if (fit_db()->inTransaction()) fit_db()->rollBack();
    fit_fail($status,$message);
}

function fit_clients_convert(array $actor,array $data): never
{
    $coach=$actor['id'];
    $id=fit_schedule_id($data['bookingId']??null);
    $candidate=fit_schedule_for_client($id,$coach);
    if (!$candidate) fit_fail(404,'Choose one of your confirmed or completed appointments.');
    fit_schedule_lock([$coach,$candidate['owner']],$actor);
    $booking=fit_schedule_for_client($id,$coach);
    if (!$booking || $booking['owner']!==$candidate['owner']) fit_clients_abort(409,'The appointment has changed. Refresh and try again.');
    $owner=$booking['owner'];
    $existing=fit_row('SELECT * FROM fit_clients WHERE coach_id=? AND (source_id=? OR owner=?)',[$coach,$id,$owner]);
    $db=fit_db();
    if ($existing) {
        $db->commit();
        fit_ok(['client'=>fit_clients_profile($existing)]);
    }
    $client=[
        'id'=>bin2hex(random_bytes(16)),'owner'=>$owner,'coachId'=>$coach,'coachName'=>$booking['coachName'],
        'name'=>$booking['name'],'email'=>$booking['email'],'phone'=>$booking['phone'],'created'=>time(),'notes'=>'',
        'stats'=>['sessions'=>0,'minutes'=>0,'sets'=>0,'reps'=>0,'volume'=>0,'last'=>0]
    ];
    $db->prepare('INSERT INTO fit_clients(id,coach_id,owner,source_id,created,version,sealed) VALUES(?,?,?,?,?,1,?)')
        ->execute([$client['id'],$coach,$owner,$id,$client['created'],fit_clients_pack($client+['source'=>$id])]);
    $db->commit();
    fit_ok(['client'=>$client+['version'=>1,'archived'=>false]]);
}

function fit_clients_get(string $coach,string $id): array
{
    $row=fit_row('SELECT * FROM fit_clients WHERE id=? AND coach_id=?',[$id,$coach]);
    if (!$row) fit_clients_abort(404,'Client not found.');
    return $row;
}

function fit_clients_store(array $client,string $source): void
{
    [$version,$archived]=[$client['version'],$client['archived']];
    unset($client['version'],$client['archived']);
    fit_db()->prepare('UPDATE fit_clients SET sealed=?,version=?,archived=? WHERE id=? AND coach_id=?')
        ->execute([fit_clients_pack($client+['source'=>$source]),$version,(int)$archived,$client['id'],$client['coachId']]);
}

function fit_clients_update(array $actor,array $data): never
{
    $coach=$actor['id'];
    $id=fit_schedule_id($data['id']??null);
    $changeNotes=array_key_exists('notes',$data);
    $changeStatus=array_key_exists('archived',$data);
    if ((!$changeStatus && !$changeNotes) || ($changeStatus && !is_bool($data['archived']))) fit_fail(422,'Choose an update.');
    if ($changeNotes) $notes=fit_shop_text($data['notes'],4000,'Private note');
    fit_schedule_lock([$coach],$actor);
    $row=fit_clients_get($coach,$id);
    $client=fit_clients_profile($row);
    if (($data['version']??null)!==$client['version']) fit_clients_abort(409,'Client changed. Refresh before saving.');
    if ($changeNotes) $client['notes']=$notes;
    if ($changeStatus) $client['archived']=$data['archived'];
    ++$client['version'];
    fit_clients_store($client,$row['source_id']);
    fit_db()->commit();
    fit_ok(['client'=>$client]);
}

// Keep summary data encrypted. Updating the prior contribution in the same
// transaction makes edits reversible without reading every historical workout.
function fit_clients_tally(array &$stats,array $session,int $sign): void
{
    $stats['sessions']+=$sign;
    $stats['minutes']+=$sign*$session['minutes'];
    foreach ($session['exercises'] as $exercise) {
        $sets=$sign*$exercise['sets'];
        $reps=$sets*$exercise['reps'];
        $stats['sets']+=$sets;
        $stats['reps']+=$reps;
        $stats['volume']=round($stats['volume']+$reps*$exercise['weight'],2);
    }
}

function fit_clients_log(array $actor,array $data): never
{
    $coach=$actor['id'];
    $clientId=fit_schedule_id($data['clientId']??null);
    $edit=($data['id']??'')!=='';
    $id=$edit?fit_schedule_id($data['id']):bin2hex(random_bytes(16));
    $token=$edit?null:fit_schedule_id($data['token']??null);
    $workout=fit_clients_workout($data);
    $bookingId=$workout['bookingId']?:null;
    fit_schedule_lock([$coach],$actor);
    $row=fit_clients_get($coach,$clientId);
    $client=fit_clients_profile($row);
    if ($client['archived']) fit_clients_abort(409,'Restore this client before logging workouts.');
    $db=fit_db();
    $version=1;
    if ($edit) {
        $previous=fit_row('SELECT * FROM fit_client_sessions WHERE client_id=? AND id=?',[$clientId,$id]);
        if (!$previous) fit_clients_abort(404,'Session not found.');
        $old=fit_clients_session($previous);
        if (($data['version']??null)!==$old['version']) fit_clients_abort(409,'Session changed. Refresh before saving.');
        $version=$old['version']+1;
        fit_clients_tally($client['stats'],$old,-1);
    } else {
        $prior=fit_row('SELECT * FROM fit_client_sessions WHERE client_id=? AND creation_token=?',[$clientId,$token]);
        if ($prior) {
            $saved=fit_clients_session($prior);
            if (json_encode(array_intersect_key($saved,$workout))!==json_encode($workout)) {
                fit_clients_abort(409,'That request has already been used.');
            }
            $db->commit();
            fit_ok(['session'=>$saved]);
        }
    }
    if ($bookingId!==null) {
        $booking=fit_schedule_for_client($bookingId,$coach);
        if (!$booking || $booking['owner']!==$client['owner'] ||
            ($client['owner']===null && $row['source_id']!==$bookingId)) {
            fit_clients_abort(422,'Choose a confirmed or completed appointment for this client.');
        }
        if ($booking['start']>time()) fit_clients_abort(422,'This appointment has not started.');
        if (fit_row('SELECT id FROM fit_client_sessions WHERE booking_id=? AND id<>?',[$bookingId,$id])) {
            fit_clients_abort(409,'This appointment already has a session. Edit that session instead.');
        }
    }
    $session=$workout+['id'=>$id,'clientId'=>$clientId];
    $sealed=fit_clients_pack($session);
    if ($edit) {
        $db->prepare('UPDATE fit_client_sessions SET booking_id=?,started=?,version=?,sealed=? WHERE client_id=? AND id=?')
            ->execute([$bookingId,$workout['start'],$version,$sealed,$clientId,$id]);
    } else {
        $db->prepare('INSERT INTO fit_client_sessions(id,client_id,booking_id,creation_token,started,version,sealed)
                      VALUES(?,?,?,?,?,1,?)')->execute([$id,$clientId,$bookingId,$token,$workout['start'],$sealed]);
    }
    fit_clients_tally($client['stats'],$session,1);
    $client['stats']['last']=(int)fit_row('SELECT MAX(started) AS latest FROM fit_client_sessions WHERE client_id=?',[$clientId])['latest'];
    fit_clients_store($client,$row['source_id']);
    $db->commit();
    fit_ok(['session'=>$session+['version'=>$version]]);
}

function fitness_clients(string $action,array $data): never
{
    $user=fit_user();
    session_write_close();
    $mine=$action==='clients-mine';
    if (!$mine && !fit_schedule_is_host($user)) fit_fail(403,'Coach access required.');
    $id=$user['id'];
    fit_clients_prepare(fit_db());
    if ($mine || $action==='clients-list') fit_clients_roster($id,$mine,$data);
    if ($action==='clients-update') fit_clients_update($user,$data);
    fit_schedule_prepare(fit_db());
    if ($action==='clients-convert') fit_clients_convert($user,$data);
    if ($action==='clients-session') fit_clients_log($user,$data);
    if ($action==='clients-detail') {
        $clientId=fit_schedule_id($data['id']??null);
        fit_db()->beginTransaction();
        $row=fit_clients_get($id,$clientId);
        $client=fit_clients_profile($row);
        $bookings=$client['owner']!==null?fit_schedule_for_member($client['owner'],$id):
            array_values(array_filter([fit_schedule_for_client($row['source_id'],$id)]));
        $sessions=fit_clients_history($clientId);
        fit_db()->commit();
        fit_ok(compact('client','sessions','bookings'));
    }
    fit_fail(404,'Unknown client action.');
}
