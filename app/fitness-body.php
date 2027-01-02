<?php
declare(strict_types=1);
if (!defined('FITNESS_API')) { http_response_code(404); exit; }

// Body data is never part of the general workout journal or report payload.
// Only the authenticated member can address that member's private records.
function body_tables(PDO $db): void
{
    if (fit_mysql()) return;
    $db->exec("CREATE TABLE IF NOT EXISTS fit_body(
        owner TEXT PRIMARY KEY REFERENCES fit_users(id) ON DELETE CASCADE,
        revision INTEGER NOT NULL, profile TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS fit_body_entries(
        owner TEXT NOT NULL REFERENCES fit_body(owner) ON DELETE CASCADE,
        id TEXT NOT NULL, created INTEGER NOT NULL, record TEXT NOT NULL,
        PRIMARY KEY(owner,id)
    );
    CREATE TABLE IF NOT EXISTS fit_body_views(
        owner TEXT NOT NULL, entry TEXT NOT NULL, angle INTEGER NOT NULL CHECK(angle BETWEEN 0 AND 7),
        bytes INTEGER NOT NULL, image TEXT NOT NULL,
        PRIMARY KEY(owner,entry,angle),
        FOREIGN KEY(owner,entry) REFERENCES fit_body_entries(owner,id) ON DELETE CASCADE
    );");
}
function body_unpack(string $key,string $sealed): string
{
    $plain=fit_open($sealed);
    if (!str_starts_with($plain,$key."\n")) throw new RuntimeException('Body record mismatch');
    return substr($plain,strlen($key)+1);
}
function body_pack(string $key,string $plain): string
{
    return fit_seal($key."\n".$plain);
}
function body_quota(): int
{
    $mb=(int)getenv('FITNESS_BODY_QUOTA_MB');
    return ($mb>0?min($mb,1048576):256)*1048576;
}
function body_text(mixed $v,int $limit): string
{
    if (!is_string($v) || strlen($v)>4*$limit || preg_match('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/',$v)
        || preg_match_all('/./us',$v)>$limit) fit_fail(422,"Enter a shorter note, up to $limit characters.");
    return trim($v);
}
// Only aggregate ranges and camera quality accompany a calibration.
// Neither images nor raw pose tracks are accepted by this endpoint.
function body_calibration(mixed $d): array
{
    $ranges=['v'=>[1,1],'time'=>[946684800000,4102444800000],'views'=>[1,4],
        'frames'=>[8,5000],'quality'=>[0,1],'standKnee'=>[0,180],'standLean'=>[0,90],'noise'=>[0,1],
        'walkKnee'=>[0,180],'cadence'=>[0,300],'armRaise'=>[0,180],'bendLean'=>[0,90],
        'seatKnee'=>[0,180],'seatHip'=>[0,180],'seatLean'=>[0,90]];
    // Version one is intentionally unchanged. Version two carries only a
    // bounded set of measurements and per-movement provenance, never tracks.
    $steps=null;
    if (is_array($d) && ($d['v']??null)===2) {
        $ranges['v']=[2,2];
        $ranges['frames']=[8,7500]; // legacy aggregate plus new records
        $ranges+=['sideTurn'=>[0,120],'leftKnee'=>[0,180],'rightKnee'=>[0,180],
            'squatKnee'=>[0,180],'riseSeconds'=>[0,30],'depthRatio'=>[1,4]];
        $fields=['Stand'=>['standKnee','standLean','noise'],'Walk'=>['walkKnee','cadence'],
            'Arms'=>['armRaise'],'Bend'=>['bendLean'],'Sit'=>['seatKnee','seatHip','seatLean'],
            'Side'=>['sideTurn'],'Left'=>['leftKnee'],'Right'=>['rightKnee'],'Squat'=>['squatKnee'],
            'Rise'=>['riseSeconds'],'Depth'=>['depthRatio']];
        $steps=$d['steps']??null;
        unset($d['steps']);
        if (!is_array($steps) || array_diff_key($steps,$fields) || !isset($steps['Stand'])) {
            fit_fail(422,'Check the calibration steps.');
        }
        foreach ($fields as $name=>$keys) {
            $present=count(array_intersect($keys,array_keys($d)));
            if (!$present && !array_key_exists($name,$steps)) continue;
            $detail=$steps[$name]??null;
            $source=$detail['source']??null;
            $legacy=$source==='legacy';
            if (!$present || !is_array($detail) || (!$legacy && $present!==count($keys))
                || !in_array($source,['camera','phone','multi','legacy'],true)
                || ($legacy && !in_array($name,['Stand','Walk','Arms','Bend','Sit'],true))) {
                fit_fail(422,'Incomplete calibration step.');
            }
            $bounded=['time'=>$ranges['time'],'views'=>$ranges['views'],'quality'=>$ranges['quality'],
                'frames'=>$legacy?($name==='Stand'?[8,5000]:[0,0]):[8,225]];
            if ($name==='Stand' && array_key_exists('height',$detail)) $bounded['height']=[130,220];
            unset($detail['source']);
            if (array_diff_key($detail,$bounded) || array_diff_key($bounded,$detail)) fit_fail(422,'Invalid movement summary.');
            foreach ($detail as $key=>$value) {
                [$lo,$hi]=$bounded[$key];
                if ((!is_float($value) && !is_int($value)) || !is_finite($value) || $value<$lo || $value>$hi
                    || (in_array($key,['time','views','frames'],true) && !is_int($value))) {
                    fit_fail(422,'Invalid movement summary.');
                }
            }
        }
        $total=array_sum(array_column($steps,'frames'));
        $weighted=array_sum(array_map(fn($r)=>$r['frames']*$r['quality'],$steps))/$total;
        if (($d['frames']??null)!==$total || ($d['views']??null)!==min(array_column($steps,'views'))
            || abs((is_numeric($d['quality']??null)?$d['quality']:-1)-$weighted)>.000501) {
            fit_fail(422,'Check the calibration totals.');
        }
    }
    if (!is_array($d) || array_diff_key($d,$ranges) || array_diff_key(array_slice($ranges,0,8,true),$d)) {
        fit_fail(422,'Finish the standing sample before saving.');
    }
    foreach ($d as $k=>$v) {
        [$lo,$hi]=$ranges[$k];
        if ((!is_int($v) && !is_float($v)) || !is_finite($v) || $v<$lo || $v>$hi ||
            (in_array($k,['v','time','views','frames'],true) && !is_int($v))) {
            fit_fail(422,'Check the movement sample and try again.');
        }
    }
    if ($steps!==null) $d['steps']=$steps;
    return $d;
}

function body_profile(mixed $profile,bool $metricsOnly=false): array
{
    if (!is_array($profile)) fit_fail(422,'A body profile is required.');
    $ranges=[
        'height'=>[130,220],'mass'=>[20,400],'targetMass'=>[20,400],
        'waist'=>[30,300],'chest'=>[30,300],'hips'=>[30,300],'leg'=>[15,160],'arm'=>[8,110],
        'shoulders'=>[15,85],'upper'=>[12,65],'fore'=>[10,60],'thigh'=>[18,85],'shin'=>[18,85],'hipWidth'=>[6,60]
    ];
    $whole=['minutes'=>[1,180],'frequency'=>[1,7],'age'=>[13,110]];
    $choices=[
        'unit'=>['us','metric'],'experience'=>['new','regular','advanced'],
        'equipment'=>['frame','chair','free'],'goal'=>['balance','core','legs','arms','repeat'],
        'reminder'=>['off','daily','weekly','monthly']
    ];
    $out=[];
    foreach ($profile as $key=>$v) {
        if (isset($ranges[$key]) || (!$metricsOnly && isset($whole[$key]))) {
            [$min,$max]=$ranges[$key]??$whole[$key];
            if ((!is_int($v) && !is_float($v)) || !is_finite($v) || $v<$min || $v>$max ||
                (isset($whole[$key]) && (int)$v!=$v)) fit_fail(422,"Check $key. Enter a value from $min to $max.");
            $out[$key]=isset($whole[$key])?(int)$v:$v;
        } elseif (!$metricsOnly && isset($choices[$key]) && in_array($v,$choices[$key],true)) {
            $out[$key]=$v;
        } elseif (!$metricsOnly && $key==='calibration') {
            $out[$key]=body_calibration($v);
        } elseif (!$metricsOnly && $key==='mobility') {
            $out[$key]=body_text($v,300);
        } elseif (!$metricsOnly && $key==='specialist' && is_bool($v)) {
            $out[$key]=$v;
        } else {
            fit_fail(422,'Check the profile fields and preferences.');
        }
    }
    $fit=$out['calibration']['steps']['Stand']['height']??null;
    if ($fit!==null && abs(($out['height']??0)-$fit)>.05) {
        fit_fail(422,'Review your standing fit after changing height in Workout.');
    }
    return $out;
}
function body_checkin(mixed $entry): array
{
    if (!is_array($entry) || array_diff_key($entry,array_flip(['date','note','metrics','measured','estimated']))) fit_fail(422,'Invalid check-in.');
    $d=$entry['date']??null;
    if (!is_string($d) || !preg_match('/^(\d{4})-(\d\d)-(\d\d)$/D',$d,$m)
        || !checkdate((int)$m[2],(int)$m[3],(int)$m[1]) || $d<'1900-01-01' || $d>gmdate('Y-m-d',time()+14*3600)) {
        fit_fail(422,'Choose a valid check-in date.');
    }
    $metrics=body_profile($entry['metrics']??[],true);
    $out=['date'=>$d,'note'=>body_text($entry['note']??'',1000),'metrics'=>(object)$metrics];
    // A missing list on pre-R29 records means the origin is unknown. An
    // explicit empty list is a snapshot with no new measurements.
    $remaining=$metrics;
    unset($remaining['targetMass']);
    foreach (['measured','estimated'] as $source) {
        if (!array_key_exists($source,$entry)) continue;
        $keys=$entry[$source];
        if (!is_array($keys) || !array_is_list($keys) || !isset($entry['measured'])) fit_fail(422,'Check measurement sources.');
        foreach ($keys as $key) {
            if (!is_string($key) || !isset($remaining[$key])) fit_fail(422,'Check measurement sources.');
            unset($remaining[$key]);
        }
        $out[$source]=$keys;
    }
    return $out;
}

// Accept the JPEGs produced by the capture canvas without requiring GD.
// Parse each marker and entropy-coded scan, including progressive scans.
// Drop all APPn and COM segments, which may hold EXIF/GPS or thumbnails.
// A trailing payload, second file or unsupported encoding is rejected.
function body_jpeg(mixed $url): string
{
    $prefix='data:image/jpeg;base64,';
    if (!is_string($url) || !str_starts_with($url,$prefix)) fit_fail(422,'Choose a JPEG image.');
    if (strlen($url)>strlen($prefix)+2097152) fit_fail(413,'Each JPEG must be 1.5 MiB or smaller.');
    $encoded=substr($url,strlen($prefix));
    $src=base64_decode($encoded,true);
    $bad=static function(): never { fit_fail(422,'Invalid JPEG. Retake this view or use another picture.'); };
    if ($src===false || !str_starts_with($src,"\xFF\xD8") || base64_encode($src)!==$encoded) $bad();
    $n=strlen($src);
    $pos=2;
    $dst="\xFF\xD8";
    $frame=$tables=$codes=false;
    $scans=0;
    $markers=0;
    while ($pos<$n) {
        if (++$markers>2048 || $src[$pos]!=="\xFF") $bad();
        while ($pos<$n && $src[$pos]==="\xFF") ++$pos;
        if ($pos>=$n) $bad();
        $tag=ord($src[$pos++]);
        if ($tag===0xD9) {
            if (!$scans || $pos!==$n) $bad();
            return $dst."\xFF\xD9";
        }
        if ($pos+2>$n) $bad();
        $len=unpack('n',$src,$pos)[1];
        if ($len<2 || $pos+$len>$n) $bad();
        if ($tag===0xFE || ($tag>=0xE0 && $tag<=0xEF)) {
            $pos+=$len;
            continue;
        }
        if ($tag===0xC0 || $tag===0xC1 || $tag===0xC2) {
            if ($frame || $len<11 || ord($src[$pos+2])!==8) $bad();
            $dim=unpack('nh/nw/Cchannels',$src,$pos+3);
            if ($dim['w']<1 || $dim['h']<1 || $dim['w']>4096 || $dim['h']>4096) fit_fail(422,'Use a photo up to 4096 pixels per side.');
            if (!in_array($dim['channels'],[1,3],true) || $len!==8+3*$dim['channels']) $bad();
            $frame=true;
        } elseif ($tag===0xDB && $len>=67) {
            $tables=true;
        } elseif ($tag===0xC4 && $len>=20) {
            $codes=true;
        } elseif ($tag===0xDA) {
            if (!$frame || !$tables || !$codes || $len<8 || $len!==6+2*ord($src[$pos+2]) || ++$scans>128) $bad();
        } elseif ($tag!==0xDD || $len!==4) {
            $bad();
        }
        $dst.="\xFF".chr($tag).substr($src,$pos,$len);
        $pos+=$len;
        if ($tag===0xDA) {
            $scan=$pos;
            while (true) {
                $next=strpos($src,"\xFF",$pos);
                if ($next===false || $next+1>=$n) $bad();
                $type=ord($src[$next+1]);
                if ($type!==0 && ($type<0xD0 || $type>0xD7)) {
                    if ($next===$scan) $bad();
                    $dst.=substr($src,$scan,$next-$scan);
                    $pos=$next;
                    break;
                }
                $pos=$next+2;
            }
        }
    }
    $bad();
}

function body_snapshot(string $owner,int $version,?string $sealed): array
{
    $profile=$sealed===null?(object)[]:json_decode(body_unpack("profile/$owner",$sealed),false,16,JSON_THROW_ON_ERROR);
    $used=0;
    $photos=[];
    $q=fit_db()->prepare('SELECT entry,angle,bytes FROM fit_body_views WHERE owner=? ORDER BY entry,angle');
    $q->execute([$owner]);
    foreach ($q as $r) {
        $used+=(int)$r['bytes'];
        $photos[$r['entry']][]=(int)$r['angle'];
    }
    $q=fit_db()->prepare('SELECT id,created,`record` FROM fit_body_entries WHERE owner=? ORDER BY created DESC,rowid DESC');
    $q->execute([$owner]);
    $entries=[];
    foreach ($q as $r) {
        $id=$r['id'];
        $entry=json_decode(body_unpack("entry/$owner/$id",$r['record']),false,16,JSON_THROW_ON_ERROR);
        $entries[]=['id'=>$id,'created'=>(int)$r['created'],'photos'=>$photos[$id]??[]]+(array)$entry;
    }
    usort($entries,static fn($a,$b)=>strcmp($b['date'],$a['date']));
    return compact('profile','version','entries')+['usedBytes'=>$used,'quotaBytes'=>body_quota()];
}
function fitness_body(string $action,array $data): never
{
    $owner=fit_user()['id'];
    if (($data['account']??null)!==$owner) fit_fail(403,'Account changed. Reopen My body.');
    $allowed=[
        'body-list'=>[],'body-photo'=>['id','angle'],'body-save'=>['profile','entry'],'body-history'=>['entry'],
        'body-add'=>['id','angle','data'],'body-remove'=>['id','angle'],'body-delete'=>['id'],'body-clear'=>[]
    ];
    if (!isset($allowed[$action])) fit_fail(404,'Unknown operation.');
    if (array_diff(array_keys($data),$allowed[$action],['account','version'])) fit_fail(422,'Check the request fields.');
    $write=!in_array($action,['body-list','body-photo'],true);
    $id=$data['id']??null;
    $angle=$data['angle']??null;
    if (in_array('id',$allowed[$action],true) && (!is_string($id) || !preg_match('/^[a-f0-9]{32}$/D',$id))) {
        fit_fail(422,'Choose a valid check-in.');
    }
    if (in_array('angle',$allowed[$action],true) && (!is_int($angle) || $angle<0 || $angle>7)) {
        fit_fail(422,'Choose one of the eight views.');
    }
    if ($write && (!is_int($data['version']??null) || $data['version']<0)) fit_fail(422,'Refresh your profile before saving.');
    if ($action==='body-save') {
        $new=body_profile($data['profile']??null);
        if (array_key_exists('entry',$data)) $entry=body_checkin($data['entry']);
    } elseif ($action==='body-history') {
        $entry=body_checkin($data['entry']??null);
        $entry['historyOnly']=true;
    }
    if ($action==='body-add') $image=body_jpeg($data['data']??null);
    $db=fit_db();
    body_tables($db);
    $mysql=fit_mysql();
    $finish=static function(bool $commit) use ($db,$mysql): void {
        if (!$mysql) {
            $db->exec($commit?'COMMIT':'ROLLBACK');
        } elseif ($commit) {
            $db->commit();
        } elseif ($db->inTransaction()) {
            $db->rollBack();
        }
    };
    $fail=static function(int $status,string $message) use ($finish): never {
        $finish(false);
        fit_fail($status,$message);
    };
    // Serialize each mutation and take a consistent snapshot. Clearing the
    // account never reuses an earlier revision from a stale browser tab.
    if ($mysql) {
        $db->exec('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
        $db->beginTransaction();
    } else {
        $db->exec($write?'BEGIN IMMEDIATE':'BEGIN');
    }
    try {
        // Lock an existing owner, including before the first profile row exists.
        // Only then read a snapshot, so a waiting writer sees the new version.
        if ($mysql && $write) fit_row('SELECT id FROM fit_users WHERE id=? FOR UPDATE',[$owner]);
        if (!fit_current()) $fail(401,'Sign in to Fitness again.');
        $row=fit_row('SELECT revision,profile FROM fit_body WHERE owner=?',[$owner]);
        $version=(int)($row['revision']??0);
        $sealed=$row['profile']??null;
        if ($write && $version!==$data['version']) $fail(409,'A newer version is saved. Refresh to review it.');
        if ($id!==null && !fit_row('SELECT 1 FROM fit_body_entries WHERE owner=? AND id=?',[$owner,$id])) {
            $fail(404,'Check-in unavailable.');
        }
        if ($action==='body-photo') {
            $r=fit_row('SELECT image FROM fit_body_views WHERE owner=? AND entry=? AND angle=?',[$owner,$id,$angle]);
            if (!$r) $fail(404,'Photo unavailable.');
            $photo=body_unpack("photo/$owner/$id/$angle",$r['image']);
            $finish(true);
            fit_ok(['data'=>'data:image/jpeg;base64,'.base64_encode($photo)]);
        }
        $extra=[];
        if ($write) {
            ++$version;
            if ($sealed===null || $action==='body-save' || $action==='body-clear') {
                $sealed=body_pack("profile/$owner",json_encode((object)($new??[]),JSON_THROW_ON_ERROR));
            }
            if ($row) {
                $db->prepare('UPDATE fit_body SET revision=?,profile=? WHERE owner=?')->execute([$version,$sealed,$owner]);
            } else {
                $db->prepare('INSERT INTO fit_body(owner,revision,profile) VALUES(?,?,?)')->execute([$owner,$version,$sealed]);
            }
            if (isset($entry)) {
                if (isset($new['calibration'])) $entry['calibration']=$new['calibration'];
                $key=bin2hex(random_bytes(16));
                $payload=body_pack("entry/$owner/$key",json_encode($entry,JSON_THROW_ON_ERROR));
                $db->prepare('INSERT INTO fit_body_entries(owner,id,created,`record`) VALUES(?,?,?,?)')
                    ->execute([$owner,$key,(int)floor(microtime(true)*1000),$payload]);
                $extra=['entryId'=>$key];
            } elseif ($action==='body-add') {
                $bytes=strlen($image);
                $other=(int)fit_row('SELECT COALESCE(SUM(bytes),0) AS used FROM fit_body_views
                    WHERE owner=? AND NOT(entry=? AND angle=?)',[$owner,$id,$angle])['used'];
                if ($bytes+$other>body_quota()) $fail(413,'Photo storage is full. Remove a saved image or upload a smaller one.');
                $db->prepare('REPLACE INTO fit_body_views(owner,entry,angle,bytes,image) VALUES(?,?,?,?,?)')
                    ->execute([$owner,$id,$angle,$bytes,body_pack("photo/$owner/$id/$angle",$image)]);
            } elseif ($action==='body-remove') {
                $q=$db->prepare('DELETE FROM fit_body_views WHERE owner=? AND entry=? AND angle=?');
                $q->execute([$owner,$id,$angle]);
                if (!$q->rowCount()) $fail(404,'Photo unavailable.');
            } elseif ($action==='body-delete') {
                $db->prepare('DELETE FROM fit_body_entries WHERE owner=? AND id=?')->execute([$owner,$id]);
            } elseif ($action==='body-clear') {
                $db->prepare('DELETE FROM fit_body_entries WHERE owner=?')->execute([$owner]);
            }
        }
        $out=body_snapshot($owner,$version,$sealed)+$extra;
        $finish(true);
    } catch (Throwable $e) {
        $finish(false);
        throw $e;
    }
    fit_ok($out);
}
