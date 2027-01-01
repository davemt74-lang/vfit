<?php
declare(strict_types=1);
if (!defined('FITNESS_API')) { http_response_code(404); exit; }
require_once __DIR__.'/fitness-shop.php';

// Times in the index are UTC seconds. Recurring hours are local wall times.
// The original R26 admin enquiry queue remains independent of coach calendars.
const FIT_SCHEDULE_STATES=['pending','confirmed','cancelled','declined','completed','no_show'];
const FIT_SCHEDULE_FORMATS=['virtual','in_person'];
const FIT_SCHEDULE_PAGE=50;

function fit_schedule_definitions(bool $mysql=true): array
{
    $id=$mysql?'CHAR(32) CHARACTER SET ascii COLLATE ascii_bin':'TEXT';
    $sealed=$mysql?'MEDIUMTEXT CHARACTER SET ascii COLLATE ascii_bin':'TEXT';
    $indexes=$mysql?', INDEX schedule_host (coach_id,starts), INDEX schedule_member (owner,starts),
        INDEX schedule_time (starts,id)':'';
    return [
        'fit_schedule_profiles'=>"
            coach_id $id NOT NULL PRIMARY KEY, published INT NOT NULL, version INT NOT NULL,
            sealed $sealed NOT NULL, photo $sealed NULL,
            FOREIGN KEY (coach_id) REFERENCES fit_users(id) ON DELETE CASCADE",
        'fit_schedule_bookings'=>"
            id $id NOT NULL PRIMARY KEY, coach_id $id NOT NULL, owner $id NULL,
            starts BIGINT NOT NULL, ends BIGINT NOT NULL, blocked_until BIGINT NOT NULL,
            status VARCHAR(16) NOT NULL, version INT NOT NULL, created BIGINT NOT NULL,
            updated BIGINT NOT NULL, sealed $sealed NOT NULL,
            FOREIGN KEY (coach_id) REFERENCES fit_users(id),
            FOREIGN KEY (owner) REFERENCES fit_users(id) ON DELETE SET NULL $indexes",
        'fit_schedule_events'=>"
            booking_id $id NOT NULL, revision INT NOT NULL, actor $id NULL,
            event_type VARCHAR(16) NOT NULL, occurred BIGINT NOT NULL,
            prior_start BIGINT NULL, new_start BIGINT NOT NULL, new_status VARCHAR(16) NOT NULL,
            PRIMARY KEY (booking_id,revision),
            FOREIGN KEY (booking_id) REFERENCES fit_schedule_bookings(id) ON DELETE CASCADE"
    ];
}

function fit_schedule_prepare(PDO $db): void
{
    $mysql=fit_mysql();
    $tables=fit_schedule_definitions($mysql);
    if ($mysql) {
        $found=$db->query("SHOW TABLES LIKE 'fit_schedule_%'")->fetchAll(PDO::FETCH_COLUMN);
        $tables=array_diff_key($tables,array_flip($found));
    }
    foreach ($tables as $table=>$definition) {
        $engine=$mysql?' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci':'';
        $db->exec("CREATE TABLE IF NOT EXISTS $table ($definition)$engine");
    }
    if (!$mysql) {
        $db->exec('CREATE INDEX IF NOT EXISTS schedule_host ON fit_schedule_bookings(coach_id,starts)');
        $db->exec('CREATE INDEX IF NOT EXISTS schedule_member ON fit_schedule_bookings(owner,starts)');
        $db->exec('CREATE INDEX IF NOT EXISTS schedule_time ON fit_schedule_bookings(starts,id)');
    }
}

function fit_schedule_conflict(string $message): never
{
    if (fit_db()->inTransaction()) fit_db()->rollBack();
    fit_fail(409,$message);
}

function fit_schedule_is_host(?array $user): bool
{
    return in_array($user['role']??null,['admin','coach'],true);
}

// Serialize writes per coach and linked member. Lock in a deterministic order
// before the first snapshot read, including when a coach books as a member.
function fit_schedule_lock(array $ids,?array $actor): void
{
    $db=fit_db();
    $db->beginTransaction();
    $ids=array_unique(array_filter([...$ids,$actor['id']??null]));
    sort($ids,SORT_STRING);
    if (fit_mysql()) {
        foreach ($ids as $id) fit_row('SELECT id FROM fit_users WHERE id=? FOR UPDATE',[$id]);
    } else {
        $db->prepare('UPDATE fit_users SET version=version WHERE id=?')->execute([$ids[0]]);
    }
    if ($actor && !fit_current()) {
        $db->rollBack();
        fit_fail(401,'Your account changed. Sign in again.');
    }
}

function fit_schedule_id(mixed $id): string
{
    if (!is_string($id) || !preg_match('/^[0-9a-f]{32}$/D',$id)) fit_fail(422,'Choose a valid record.');
    return $id;
}

function fit_schedule_int(mixed $value,int $min,int $max,string $label): int
{
    if (!is_int($value) || $value<$min || $value>$max) fit_fail(422,"$label must be between $min and $max.");
    return $value;
}

function fit_schedule_name(mixed $value): string
{
    $name=fit_shop_text($value,90,'Name');
    if (!preg_match('/^[^\r\n\t]{2,90}$/uD',$name)) fit_fail(422,'Enter a name with 2 to 90 characters.');
    return $name;
}

function fit_schedule_zone(mixed $zone): string
{
    if (!is_string($zone) || !in_array($zone,DateTimeZone::listIdentifiers(DateTimeZone::ALL_WITH_BC),true)) {
        fit_fail(422,'Choose a time zone.');
    }
    try { new DateTimeZone($zone); } catch (Exception $error) { fit_fail(422,'Choose a valid time zone.'); }
    return $zone;
}

function fit_schedule_date(mixed $date): string
{
    if (!is_string($date) || !preg_match('/^(\d{4})-(\d\d)-(\d\d)$/D',$date,$m)
        || !checkdate((int)$m[2],(int)$m[3],(int)$m[1])) fit_fail(422,'Choose a valid date.');
    return $date;
}

function fit_schedule_photo(mixed $value): string
{
    if ($value===null || $value==='') return '';
    if (is_string($value) && strlen($value)<220000
        && preg_match('#^data:image/(jpeg|webp);base64,#D',$value,$match)) {
        $bytes=base64_decode(substr($value,strlen($match[0])),true);
        $size=$bytes!==false && strlen($bytes)<=163840 ? @getimagesizefromstring($bytes) : false;
        if ($size && $size[0]>0 && $size[0]<=1200 && $size[1]>0 && $size[1]<=1200
            && $size['mime']==='image/'.$match[1]) return $match[0].base64_encode($bytes);
    }
    fit_fail(422,'Use a JPEG or WebP photo up to 160 KB and 1200 × 1200 pixels.');
}

function fit_schedule_service(mixed $minutes): int
{
    if (!is_int($minutes) || $minutes<15 || $minutes>180 || $minutes%15!==0) {
        fit_fail(422,'Choose a duration of 15 to 180 minutes in 15-minute increments.');
    }
    return $minutes;
}

function fit_schedule_format(mixed $format): string
{
    if (!in_array($format,FIT_SCHEDULE_FORMATS,true)) fit_fail(422,'Choose virtual or in person.');
    return $format;
}

function fit_schedule_windows(mixed $windows): array
{
    if (!is_array($windows) || !array_is_list($windows) || count($windows)>8) {
        fit_fail(422,'Use up to eight windows per day.');
    }
    $clean=[];
    $pattern='/^(?:[01]\d|2[0-3]):(?:00|15|30|45)$/D';
    foreach ($windows as $row) {
        $start=$row['start']??null;
        $end=$row['end']??null;
        if (!is_string($start) || !is_string($end) || !preg_match($pattern,$start)
            || ($end!=='24:00' && !preg_match($pattern,$end)) || $start>=$end) {
            fit_fail(422,'Use 15-minute boundaries and end each window after it starts.');
        }
        $clean[]=compact('start','end');
    }
    usort($clean,fn($a,$b)=>$a['start']<=>$b['start']);
    for ($i=1;$i<count($clean);$i++) {
        if ($clean[$i]['start']<$clean[$i-1]['end']) fit_fail(422,'Availability windows cannot overlap.');
    }
    return $clean;
}

function fit_schedule_clean_profile(array $data,string $id): array
{
    $p=$data['profile']??null;
    if (!is_array($p) || ($p['id']??$id)!==$id) fit_fail(422,'Edit your own coach profile.');
    foreach (['formats','services','weekly','exceptions'] as $key) {
        if (!is_array($p[$key]??null) || !array_is_list($p[$key])) fit_fail(422,'Complete the coach profile.');
    }
    if (!$p['formats'] || !$p['services'] || count($p['formats'])>2 || count($p['services'])>12
        || !is_bool($p['published']??null) || !is_bool($p['autoConfirm']??null)
        || !in_array($p['step']??null,[15,30,60],true)) {
        fit_fail(422,'Choose at least one format, a session duration and a valid start interval.');
    }
    $formats=array_values(array_unique(array_map('fit_schedule_format',$p['formats'])));
    $services=[];
    foreach ($p['services'] as $service) {
        $minutes=fit_schedule_service($service['minutes']??null);
        if (isset($services[$minutes])) fit_fail(422,'Use each duration only once.');
        $cents=$service['cents']??null;
        if ($cents!==null) fit_schedule_int($cents,0,1000000,'Price in cents');
        $services[$minutes]=compact('minutes','cents');
    }
    ksort($services);
    $weekly=$groups=[];
    foreach ($p['weekly'] as $w) {
        $day=fit_schedule_int($w['day']??null,0,6,'Weekday');
        $groups[$day][]=$w;
    }
    ksort($groups);
    foreach ($groups as $day=>$windows) {
        foreach (fit_schedule_windows($windows) as $window) $weekly[]=['day'=>$day]+$window;
    }
    if (count($p['exceptions'])>180) fit_fail(422,'Use up to 180 date overrides.');
    $exceptions=[];
    $open=(bool)$weekly;
    foreach ($p['exceptions'] as $ex) {
        $date=fit_schedule_date($ex['date']??null);
        if (isset($exceptions[$date])) fit_fail(422,'Use one override per date.');
        $windows=fit_schedule_windows($ex['windows']??null);
        $exceptions[$date]=compact('date','windows');
        if ($windows) $open=true;
    }
    if (!$open && $p['published']) fit_fail(422,'Add available hours before publishing.');
    ksort($exceptions);
    return [
        'id'=>$id,'name'=>fit_schedule_name($p['name']??null),
        'bio'=>fit_shop_text($p['bio']??'',900,'Bio'),
        'specialties'=>fit_shop_text($p['specialties']??'',200,'Specialties'),
        'location'=>fit_shop_text($p['location']??'',160,'Location'),
        'zone'=>fit_schedule_zone($p['zone']??null),'photo'=>fit_schedule_photo($p['photo']??''),
        'formats'=>$formats,'services'=>array_values($services),'step'=>$p['step'],
        'buffer'=>fit_schedule_int($p['buffer']??null,0,120,'Buffer minutes'),
        'notice'=>fit_schedule_int($p['notice']??null,0,168,'Notice hours'),
        'horizon'=>fit_schedule_int($p['horizon']??null,1,180,'Booking horizon'),
        'autoConfirm'=>$p['autoConfirm'],'published'=>$p['published'],'weekly'=>$weekly,
        'exceptions'=>array_values($exceptions),'version'=>fit_schedule_int($p['version']??null,0,2147483646,'Revision')
    ];
}

function fit_schedule_unseal(array $row,string $id): array
{
    $record=json_decode(fit_open($row['sealed']),true,16,JSON_THROW_ON_ERROR);
    if (($record['id']??null)!==$id) throw new RuntimeException('Unexpected schedule record');
    return $record;
}

function fit_schedule_profile(array $row): array
{
    $p=fit_schedule_unseal($row,$row['coach_id']);
    if (array_key_exists('photo',$row)) $p['photo']=$row['photo']?fit_open($row['photo']):'';
    return $p;
}

function fit_schedule_own_profile(array $actor): array
{
    $row=fit_row('SELECT * FROM fit_schedule_profiles WHERE coach_id=?',[$actor['id']]);
    if ($row) return fit_schedule_profile($row);
    return ['id'=>$actor['id'],'name'=>$actor['name'],'bio'=>'','specialties'=>'','zone'=>'UTC',
        'location'=>'','photo'=>'','published'=>false,'formats'=>['virtual'],
        'services'=>[['minutes'=>30,'cents'=>null],['minutes'=>60,'cents'=>null]],
        'step'=>15,'buffer'=>0,'notice'=>2,'horizon'=>60,'autoConfirm'=>false,
        'weekly'=>[],'exceptions'=>[],'version'=>0];
}

function fit_schedule_save(array $data,array $actor): never
{
    fit_rate_limit('schedule-save',80,900,$actor['id']);
    $p=fit_schedule_clean_profile($data,$actor['id']);
    fit_schedule_lock([$actor['id']],$actor);
    $row=fit_row('SELECT version FROM fit_schedule_profiles WHERE coach_id=?',[$actor['id']]);
    if ((int)($row['version']??0)!==$p['version']) fit_schedule_conflict('Your calendar changed. Refresh before saving.');
    $p['version']++;
    $photo=$p['photo'];
    unset($p['photo']);
    $db=fit_db();
    $sql=$row?'UPDATE fit_schedule_profiles SET published=?,version=?,sealed=?,photo=? WHERE coach_id=?'
        :'INSERT INTO fit_schedule_profiles(published,version,sealed,photo,coach_id) VALUES(?,?,?,?,?)';
    $db->prepare($sql)->execute([(int)$p['published'],$p['version'],fit_seal(json_encode($p,JSON_THROW_ON_ERROR)),
        $photo!==''?fit_seal($photo):null,$actor['id']]);
    $db->commit();
    fit_ok(['profile'=>$p+['photo'=>$photo]]);
}

// Query the current role, not just the saved publication flag. A suspended or
// former coach immediately leaves the directory and cannot accept new bookings.
function fit_schedule_hosts(string $id,bool $directory=false): array
{
    // A public visitor can be the first request to an upgraded site without
    // the R26 role table. Only authenticated coaches can create profiles.
    if (!fit_row('SELECT 1 FROM fit_schedule_profiles WHERE published=1 LIMIT 1')) return [];
    $sql='SELECT p.coach_id,p.sealed'.($directory?',p.photo':'').' FROM fit_schedule_profiles p
        JOIN fit_users u ON u.id=p.coach_id LEFT JOIN fit_member_roles r ON u.id=r.user_id
        WHERE p.published=1 AND u.disabled=0 AND (u.admin=1 OR r.member_role=?)';
    $bind=['coach'];
    if ($id!=='any') { $sql.=' AND p.coach_id=?'; $bind[]=$id; }
    $q=fit_db()->prepare($sql);
    $q->execute($bind);
    $profiles=[];
    while ($row=$q->fetch()) {
        $p=fit_schedule_profile($row);
        if ($directory) unset($p['weekly'],$p['exceptions']);
        $profiles[]=$p;
    }
    usort($profiles,fn($a,$b)=>strcasecmp($a['name'],$b['name']) ?: $a['id']<=>$b['id']);
    return $profiles;
}

function fit_schedule_booking(array $row): array
{
    $out=fit_schedule_unseal($row,$row['id']);
    unset($out['digest']);
    return $out+['coachId'=>$row['coach_id'],'owner'=>$row['owner'],'start'=>(int)$row['starts'],
        'version'=>(int)$row['version'],'status'=>$row['status'],
        'created'=>(int)$row['created'],'updated'=>(int)$row['updated']];
}

function fit_schedule_for_client(string $bookingId,string $coachId): ?array
{
    $lock=fit_mysql() && fit_db()->inTransaction()?' FOR UPDATE':'';
    $row=fit_row("SELECT * FROM fit_schedule_bookings WHERE id=? AND coach_id=?
        AND status IN ('confirmed','completed')".$lock,[$bookingId,$coachId]);
    return $row?fit_schedule_booking($row):null;
}

function fit_schedule_for_member(string $memberId,string $coachId): array
{
    $q=fit_db()->prepare("SELECT * FROM fit_schedule_bookings WHERE owner=? AND coach_id=?
        AND status IN ('confirmed','completed') ORDER BY starts DESC,id");
    $q->execute([$memberId,$coachId]);
    return array_map('fit_schedule_booking',$q->fetchAll());
}

function fit_schedule_access(string $id,?array $actor,bool $lock=false): array
{
    if (!$actor) fit_fail(401,'Sign in to manage appointments.');
    $sql='SELECT * FROM fit_schedule_bookings WHERE id=?';
    $row=fit_row($sql,[$id]);
    $host=$row && ($actor['admin'] || ($row['coach_id']===$actor['id'] && fit_schedule_is_host($actor)));
    if (!$row || (!$host && $row['owner']!==$actor['id'])) fit_fail(404,'Appointment not found.');
    if ($lock) {
        fit_schedule_lock([$row['coach_id'],$row['owner']],$actor);
        $row=fit_row($sql.(fit_mysql()?' FOR UPDATE':''),[$id]);
        if (!$row || (!$host && $row['owner']!==$actor['id'])) fit_fail(404,'Appointment not found.');
    }
    if (!in_array($row['status'],['pending','confirmed'],true)) fit_schedule_conflict('This appointment is closed.');
    if (!$host && (int)$row['starts']<=time()) fit_schedule_conflict('Contact the coach to change a past appointment.');
    return [$row,$host];
}

function fit_schedule_blockers(string $coach,?string $member,int $from,int $until,?string $exclude): array
{
    $sql="SELECT coach_id,owner,starts,ends,blocked_until FROM fit_schedule_bookings
        WHERE status IN ('pending','confirmed','completed','no_show')
        AND starts>=? AND starts<? AND blocked_until>? AND (coach_id=? OR owner=?";
    // Maximum occupied interval is a 180-minute session plus a 120-minute buffer.
    $bind=[$from-300*60,$until+300*60,$from,$coach,$coach];
    if ($member!==null) {
        $sql.=' OR owner=? OR coach_id=?';
        array_push($bind,$member,$member);
    }
    $sql.=')';
    if ($exclude!==null) { $sql.=' AND id<>?'; $bind[]=$exclude; }
    $q=fit_db()->prepare($sql);
    $q->execute($bind);
    return $q->fetchAll();
}

function fit_schedule_fits(array $busy,string $coach,?string $member,int $start,int $end,int $buffer): bool
{
    foreach ($busy as $b) {
        // A member can start a different appointment as soon as their own
        // session ends. A coach's cleanup time stays reserved on their calendar.
        $until=$b['coach_id']===$coach || $b['owner']===$coach ? $end+$buffer : $end;
        $otherEnd=$b['coach_id']===$coach || $b['coach_id']===$member ? $b['blocked_until'] : $b['ends'];
        if ($until>(int)$b['starts'] && $start<(int)$otherEnd) return false;
    }
    return true;
}

function fit_schedule_minutes(string $clock): int
{
    return (int)substr($clock,0,2)*60+(int)substr($clock,3,2);
}

// Use the same calculation for browsing, creating and moving appointments.
// Iterating real instants skips DST gaps and permits both occurrences of a
// repeated hour. A session may end at a transition but cannot straddle it.
function fit_schedule_available(array $p,?string $member,int $from,int $until,int $minutes,string $format,?string $exclude): array
{
    $coach=$p['id'];
    $prices=array_column($p['services'],'cents','minutes');
    if ($coach===$member || !array_key_exists($minutes,$prices) || !in_array($format,$p['formats'],true)) return [];
    $zone=new DateTimeZone($p['zone']);
    $now=new DateTimeImmutable('now',$zone);
    $earliest=$now->getTimestamp()+3600*$p['notice'];
    $stop=$now->setTime(0,0)->modify('+'.($p['horizon']+1).' days')->getTimestamp();
    $first=(int)ceil(max($from,$earliest)/900)*900;
    $until=min($until,$stop);
    if ($first>=$until) return [];
    $weekly=[];
    foreach ($p['weekly'] as $w) $weekly[$w['day']][]=$w;
    $overrides=array_column($p['exceptions'],'windows','date');
    $busy=fit_schedule_blockers($coach,$member,$first,$until,$exclude);
    $slots=[];
    for ($start=$first;$start<$until;$start+=900) {
        $local=$now->setTimestamp($start);
        $windows=$overrides[$local->format('Y-m-d')]??$weekly[$local->format('w')]??[];
        $clock=60*(int)$local->format('G')+(int)$local->format('i');
        foreach ($windows as $w) {
            $offset=$clock-fit_schedule_minutes($w['start']);
            if ($offset<0 || $offset%$p['step'] || $clock+$minutes>fit_schedule_minutes($w['end'])) continue;
            $end=$start+$minutes*60;
            if ($local->getOffset()!==$now->setTimestamp($end-1)->getOffset()) continue;
            if (fit_schedule_fits($busy,$coach,$member,$start,$end,$p['buffer']*60)) {
                $slots[]=['coachId'=>$coach,'start'=>$start,'cents'=>$prices[$minutes]];
            }
            break;
        }
    }
    return $slots;
}

function fit_schedule_slots(array $data,?array $actor): never
{
    fit_rate_limit('schedule-slots',300,900);
    $coach=$data['coachId']??'any';
    if ($coach!=='any') fit_schedule_id($coach);
    $minutes=fit_schedule_service($data['minutes']??null);
    $format=fit_schedule_format($data['format']??null);
    $days=fit_schedule_int($data['days']??7,1,14,'Days');
    $zone=new DateTimeZone(fit_schedule_zone($data['zone']??null));
    $start=new DateTimeImmutable(fit_schedule_date($data['date']??null),$zone);
    $from=$start->getTimestamp();
    $until=$start->modify("+$days days")->getTimestamp();
    $member=$actor['id']??null;
    $exclude=null;
    if (($data['bookingId']??'')!=='') {
        $exclude=fit_schedule_id($data['bookingId']);
        [$row]=fit_schedule_access($exclude,$actor);
        $b=fit_schedule_booking($row);
        if ($coach!==$b['coachId'] || $minutes!==$b['minutes'] || $format!==$b['format']) {
            fit_fail(422,'Rescheduling keeps your coach, duration and format.');
        }
        $member=$b['owner'];
    }
    $slots=[];
    foreach (fit_schedule_hosts($coach) as $p) {
        foreach (fit_schedule_available($p,$member,$from,$until,$minutes,$format,$exclude) as $slot) {
            $slots[]=$slot;
        }
    }
    usort($slots,fn($a,$b)=>$a['start']<=>$b['start']);
    fit_ok(['slots'=>$slots]);
}

function fit_schedule_start(mixed $value): int
{
    if (!is_int($value) || $value%900!==0 || $value<=0 || $value>4102444800) {
        fit_fail(422,'Select an available appointment time.');
    }
    return $value;
}

function fit_schedule_reserve(string $coach,?string $owner,int $start,int $minutes,string $format,?string $exclude=null): array
{
    $p=fit_schedule_hosts($coach)[0]??null;
    if ($p===null) fit_schedule_conflict('This coach is no longer available.');
    $slot=fit_schedule_available($p,$owner,$start,$start+1,$minutes,$format,$exclude)[0]??null;
    if (!$slot) fit_schedule_conflict('That time is unavailable. Choose another slot.');
    return [$p,$slot['cents']];
}

function fit_schedule_event(array $booking,?string $actor,string $event,?int $prior=null): void
{
    fit_db()->prepare('INSERT INTO fit_schedule_events
        (booking_id,revision,actor,event_type,occurred,prior_start,new_start,new_status) VALUES(?,?,?,?,?,?,?,?)')
        ->execute([$booking['id'],$booking['version'],$actor,$event,$booking['updated'],$prior,$booking['start'],$booking['status']]);
}

function fit_schedule_book(array $data,?array $actor,string $scope): never
{
    fit_rate_limit('schedule-book',36);
    if (($data['website']??'')!=='' || array_diff(array_keys($data),
        ['coachId','start','minutes','format','name','email','phone','message','zone','token','website','version'])) {
        fit_fail(422,'Only submit the fields on this form.');
    }
    $token=fit_schedule_id($data['token']??null);
    $coach=fit_schedule_id($data['coachId']??null);
    $owner=$actor['id']??null;
    if ($owner===$coach) fit_fail(422,'Choose another coach for your appointment.');
    $start=fit_schedule_start($data['start']??null);
    $minutes=fit_schedule_service($data['minutes']??null);
    $format=fit_schedule_format($data['format']??null);
    $version=fit_schedule_int($data['version']??null,1,2147483647,'Coach profile revision');
    $name=fit_schedule_name($data['name']??null);
    $email=fit_email($data['email']??null);
    $phone=fit_shop_text($data['phone']??'',60,'Phone number');
    if ($phone!=='' && (!preg_match('/^[0-9+(). #xX-]+$/D',$phone) || preg_match_all('/[0-9]/',$phone)<7)) {
        fit_fail(422,'Enter a valid phone number or leave it blank.');
    }
    $message=fit_shop_text($data['message']??'',1600,'Message');
    $zone=fit_schedule_zone($data['zone']??null);
    $id=substr(hash_hmac('sha256',"booking-v1\0".$scope."\0".$token,fit_key()),0,32);
    $record=compact('id','name','email','phone','message','zone','minutes','format');
    $digest=hash('sha256',json_encode([$coach,$start,$version,$record],JSON_THROW_ON_ERROR));
    $db=fit_db();
    fit_schedule_lock([$coach,$owner],$actor);
    $old=fit_row('SELECT * FROM fit_schedule_bookings WHERE id=?',[$id]);
    if ($old) {
        if ($old['owner']!==$owner || fit_schedule_unseal($old,$id)['digest']!==$digest) {
            fit_schedule_conflict('This request was already submitted. Start a new booking.');
        }
        $db->commit();
        fit_ok(['booking'=>fit_schedule_booking($old)]);
    }
    [$p,$cents]=fit_schedule_reserve($coach,$owner,$start,$minutes,$format);
    if ($version!==$p['version']) fit_schedule_conflict('The coach changed their schedule. Refresh before booking.');
    fit_rate_limit('schedule-contact',8,900,$email);
    $record+=['coachName'=>$p['name'],'coachZone'=>$p['zone'],'location'=>$format==='in_person'?$p['location']:'',
        'cents'=>$cents,'digest'=>$digest,'reply'=>''];
    $status=$p['autoConfirm']?'confirmed':'pending';
    $now=time();
    $end=$start+60*$minutes;
    try {
        $db->prepare('INSERT INTO fit_schedule_bookings
            (id,coach_id,owner,starts,ends,blocked_until,status,version,created,updated,sealed) VALUES(?,?,?,?,?,?,?,1,?,?,?)')
            ->execute([$id,$coach,$owner,$start,$end,$end+60*$p['buffer'],$status,$now,$now,fit_seal(json_encode($record,JSON_THROW_ON_ERROR))]);
    } catch (PDOException $error) {
        if (!fit_duplicate($error)) throw $error;
        fit_schedule_conflict('Booking already submitted. Refresh your appointments.');
    }
    $booking=fit_schedule_booking(fit_row('SELECT * FROM fit_schedule_bookings WHERE id=?',[$id]));
    fit_schedule_event($booking,$owner,'book');
    $db->commit();
    fit_ok(compact('booking'));
}

function fit_schedule_change(array $data,array $actor): never
{
    fit_rate_limit('schedule-change',180,900,$actor['id']);
    $id=fit_schedule_id($data['id']??null);
    $action=$data['action']??null;
    if (!in_array($action,['confirm','decline','cancel','complete','no_show','reply','reschedule'],true)
        || array_diff(array_keys($data),['id','action','version','reply','start'])) fit_fail(422,'Choose an appointment action.');
    $checkLinked=in_array($action,['cancel','reschedule','no_show','decline'],true);
    if ($checkLinked) {
        // Existing sites may not have opened client records yet. Run any
        // first-use DDL before acquiring the shared coach transaction lock.
        require_once __DIR__.'/fitness-clients.php';
        fit_clients_prepare(fit_db());
    }
    [$row,$host]=fit_schedule_access($id,$actor,true);
    if (!$host && (!in_array($action,['cancel','reschedule'],true) || array_key_exists('reply',$data))) {
        fit_fail(403,'Only the assigned coach or an admin can make this change.');
    }
    if (($data['version']??null)!==(int)$row['version']) fit_schedule_conflict('Appointment changed. Refresh and try again.');
    if ($checkLinked && fit_row('SELECT id FROM fit_client_sessions WHERE booking_id=?',[$id])) {
        fit_schedule_conflict('The coach must unlink the saved workout before changing this appointment.');
    }
    $record=fit_schedule_unseal($row,$id);
    $status=$row['status'];
    $start=(int)$row['starts'];
    $blocked=(int)$row['blocked_until'];
    $now=time();
    if ($action==='reply' || array_key_exists('reply',$data)) {
        $record['reply']=fit_shop_text($data['reply']??'',1600,'Reply');
    }
    if ($action==='reschedule') {
        $start=fit_schedule_start($data['start']??null);
        if ($start===(int)$row['starts']) fit_fail(422,'Choose a different time.');
        [$p]=fit_schedule_reserve($row['coach_id'],$row['owner'],$start,$record['minutes'],$record['format'],$id);
        $blocked=$start+60*($record['minutes']+$p['buffer']);
        // Preserve the original quote. A member moving a confirmed booking
        // returns to pending when the coach requires approval.
        if (!$host) $status=$p['autoConfirm']?'confirmed':'pending';
        $record['coachZone']=$p['zone'];
        $record['location']=$record['format']==='in_person'?$p['location']:'';
    } elseif ($action==='cancel') {
        $status='cancelled';
    } elseif ($action==='confirm' || $action==='decline') {
        if ($status!=='pending') fit_schedule_conflict('Only pending requests can be accepted or declined.');
        $status=$action==='confirm'?'confirmed':'declined';
    } elseif ($action==='complete' || $action==='no_show') {
        if ($status!=='confirmed' || $start>$now) fit_schedule_conflict('This appointment must be confirmed and have started.');
        $status=$action==='complete'?'completed':'no_show';
    }
    $db=fit_db();
    $db->prepare('UPDATE fit_schedule_bookings SET status=?,starts=?,ends=?,blocked_until=?,
        version=version+1,updated=?,sealed=? WHERE id=?')
        ->execute([$status,$start,$start+60*$record['minutes'],$blocked,$now,fit_seal(json_encode($record,JSON_THROW_ON_ERROR)),$id]);
    $booking=fit_schedule_booking(fit_row('SELECT * FROM fit_schedule_bookings WHERE id=?',[$id]));
    fit_schedule_event($booking,$actor['id'],$action,(int)$row['starts']);
    $db->commit();
    fit_ok(compact('booking'));
}

function fit_schedule_list(array $data,array $actor): never
{
    $scope=$data['scope']??'mine';
    if (!in_array($scope,['mine','coach','admin'],true)) fit_fail(422,'Choose a calendar.');
    if (($scope==='coach' && !fit_schedule_is_host($actor)) || ($scope==='admin' && !$actor['admin'])) {
        fit_fail(403,'You do not have access to this calendar.');
    }
    $page=fit_schedule_int($data['page']??0,0,1000000,'Page');
    $conditions=$values=[];
    if ($scope!=='admin') {
        $conditions[]=$scope==='mine'?'owner=?':'coach_id=?';
        $values[]=$actor['id'];
    }
    $status=$data['status']??'';
    if ($status!=='') {
        if (!in_array($status,FIT_SCHEDULE_STATES,true)) fit_fail(422,'Choose a valid status.');
        $conditions[]='status=?';
        $values[]=$status;
    }
    foreach (['from'=>'starts>=?','until'=>'starts<?'] as $key=>$clause) {
        if (!isset($data[$key])) continue;
        $conditions[]=$clause;
        $values[]=fit_schedule_int($data[$key],0,4102444800,'Time');
    }
    $sql=' FROM fit_schedule_bookings'.($conditions?' WHERE '.implode(' AND ',$conditions):'');
    $total=(int)fit_row('SELECT COUNT(*) AS n'.$sql,$values)['n'];
    $stmt=fit_db()->prepare('SELECT *'.$sql.' ORDER BY starts,id LIMIT '.FIT_SCHEDULE_PAGE.' OFFSET '.($page*FIT_SCHEDULE_PAGE));
    $stmt->execute($values);
    $rows=array_map('fit_schedule_booking',$stmt->fetchAll());
    fit_ok(compact('rows','page','total'));
}

// Dashboard reminder. Return only the next time and the count of requests,
// leaving emails, names, messages and client details in the calendar.
function fit_schedule_summary(array $actor): never
{
    $host=fit_schedule_is_host($actor);
    $id=$actor['id'];
    $next=fit_row("SELECT MIN(starts) AS upcoming FROM fit_schedule_bookings
        WHERE owner=? AND starts>? AND status IN ('pending','confirmed')",[$id,time()]);
    $count=0;
    $coaching=null;
    if ($host) {
        $count=(int)fit_row("SELECT COUNT(*) AS total FROM fit_schedule_bookings
            WHERE coach_id=? AND status='pending'",[$id])['total'];
        $coaching=fit_row("SELECT MIN(starts) AS upcoming FROM fit_schedule_bookings
            WHERE coach_id=? AND starts>? AND status='confirmed'",[$id,time()])['upcoming'];
    }
    fit_ok(['pending'=>$count,'member'=>(int)$next['upcoming'],'coach'=>(int)$coaching]);
}

function fitness_schedule(string $action,array $data): never
{
    $actor=fit_current();
    if ($actor) $actor=fit_public($actor);
    $scope=$actor?'member:'.$actor['id']:'guest:'.session_id();
    session_write_close();
    if (!$actor && !in_array($action,['schedule-directory','schedule-slots','schedule-book'],true)) {
        fit_fail(401,'Sign in to manage appointments.');
    }
    if (in_array($action,['schedule-profile','schedule-save'],true) && !fit_schedule_is_host($actor)) {
        fit_fail(403,'Only coaches and admins can publish schedules.');
    }
    fit_schedule_prepare(fit_db());
    switch ($action) {
        case 'schedule-profile': fit_ok(['profile'=>fit_schedule_own_profile($actor)]);
        case 'schedule-save': fit_schedule_save($data,$actor);
        case 'schedule-directory':
            fit_rate_limit('schedule-directory',180);
            fit_ok(['coaches'=>fit_schedule_hosts('any',true)]);
        case 'schedule-slots': fit_schedule_slots($data,$actor);
        case 'schedule-book': fit_schedule_book($data,$actor,$scope);
        case 'schedule-summary': fit_schedule_summary($actor);
        case 'schedule-list': fit_schedule_list($data,$actor);
        case 'schedule-change': fit_schedule_change($data,$actor);
        default: fit_fail(404,'Unknown calendar action.');
    }
}
