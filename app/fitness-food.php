<?php
declare(strict_types=1);
if (!defined('FITNESS_API')) { http_response_code(404); exit; }

require_once __DIR__.'/fitness-diary29.php';

// Keep the calendar index and storage counts queryable. Ingredient details,
// local times, notes and photos are sealed independently of all shared reports.
function fit_food_definitions(bool $mysql=true): array
{
    $id=$mysql?'CHAR(32) CHARACTER SET ascii COLLATE ascii_bin':'TEXT';
    $day=$mysql?'CHAR(10) CHARACTER SET ascii COLLATE ascii_bin':'TEXT';
    $sealed=$mysql?'MEDIUMTEXT CHARACTER SET ascii COLLATE ascii_bin':'TEXT';
    $index=$mysql?', INDEX food_date (owner,meal_day)':'';
    return ['fit_food_entries'=>"
        owner $id NOT NULL, id $id NOT NULL, version BIGINT NOT NULL,
        meal_day $day NOT NULL, photo_bytes INT NOT NULL,
        details $sealed NOT NULL, image $sealed NULL,
        PRIMARY KEY(owner,id),
        FOREIGN KEY (owner) REFERENCES fit_users (id) ON DELETE CASCADE $index"] + diary29_definitions($id,$sealed);
}

function fit_food_prepare(PDO $db): void
{
    $mysql=fit_mysql();
    $existing=$mysql?$db->query("SHOW TABLES LIKE 'fit_food_%'")->fetchAll(PDO::FETCH_COLUMN):[];
    $engine=$mysql?' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci':'';
    foreach (fit_food_definitions($mysql) as $name=>$columns) {
        if (!in_array($name,$existing,true)) $db->exec("CREATE TABLE IF NOT EXISTS $name ($columns)$engine");
    }
    if (!$mysql) $db->exec('CREATE INDEX IF NOT EXISTS food_date ON fit_food_entries(owner,meal_day)');
    require_once __DIR__.'/fitness-nutrition29.php';
    fit_nutrition_prepare29($db);
}

function fit_food_day(mixed $day): string
{
    if (!is_string($day) || !preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D',$day,$m)
        || !checkdate((int)$m[2],(int)$m[3],(int)$m[1])) fit_fail(422,'Choose a valid meal date.');
    return $day;
}

// All concentrations are per 100 grams. A missing value must stay unknown,
// including after editing an ingredient. Sodium is in mg, energy in kcal.
const FIT_FOOD_LIMITS=['kcal'=>1000,'protein'=>100,'carbs'=>100,'fat'=>100,'fiber'=>100,'sugar'=>100,'sodium'=>100000];

function fit_food_ingredients(mixed $rows): array
{
    if (!is_array($rows) || !array_is_list($rows) || count($rows)>40) fit_fail(422,'Include up to 40 ingredients.');
    $out=[];
    foreach ($rows as $row) {
        if (!is_array($row) || array_diff(array_keys($row),['name','grams','id','served','method','source','code','ml','cupGrams','servingGrams','servingMl','region','packageSize'],array_keys(FIT_FOOD_LIMITS))) {
            fit_fail(422,'Check the ingredient fields.');
        }
        $name=body_text($row['name']??'',90);
        if ($name==='') fit_fail(422,'Enter a name for each ingredient.');
        $grams=$row['grams']??null;
        diary29_number($grams,10000);
        if ($grams==0 && !isset($row['served'])) fit_fail(422,'Enter a served amount for uneaten food.');
        $id=diary29_id($row['id']??bin2hex(random_bytes(16)));
        if (isset($out[$id])) fit_fail(422,'An ingredient was included twice. Review the rows.');
        $item=['id'=>$id,'name'=>$name,'grams'=>$grams,'served'=>diary29_number($row['served']??$grams,10000,$grams)];
        foreach (['source'=>160,'method'=>50,'code'=>14,'region'=>24,'packageSize'=>24] as $k=>$max) {
            if (isset($row[$k])) $item[$k]=body_text($row[$k],$max);
        }
        if (($item['code']??'')!=='') {
            if (!preg_match('/^(?:[0-9]{8}|[0-9]{12,14})$/D',$item['code'])) fit_fail(422,'Invalid product code.');
            $sum=0;
            foreach (str_split(strrev($item['code'])) as $n=>$v) $sum+=(int)$v*($n%2?3:1);
            if (!$sum||$sum%10) fit_fail(422,'Check the barcode digits.');
        }
        foreach (['ml','cupGrams','servingGrams','servingMl'] as $k) if (isset($row[$k])) $item[$k]=diary29_number($row[$k],10000);
        foreach (FIT_FOOD_LIMITS as $key=>$max) {
            $v=$row[$key]??null;
            if ($v!==null && ((!is_int($v) && !is_float($v)) || !is_finite($v) || $v<0 || $v>$max)) {
                fit_fail(422,"Enter $key between 0 and $max per 100 g, or leave it blank.");
            }
            $item[$key]=$v;
        }
        $out[$id]=$item;
    }
    return array_values($out);
}

function fit_food_fields(array $data): array
{
    $day=fit_food_day($data['day']??null);
    $time=$data['time']??null;
    $zone=$data['zone']??null;
    $meal=$data['meal']??null;
    if (!is_string($zone) || !in_array($zone,DateTimeZone::listIdentifiers(DateTimeZone::ALL_WITH_BC),true)
        || !($tz=timezone_open($zone))) fit_fail(422,'Choose a valid time zone.');
    if (!is_string($time) || !preg_match('/^([01]\d|2[0-3]):[0-5]\d$/D',$time)
        || (new DateTimeImmutable("$day $time",$tz))->format('Y-m-d H:i')!=="$day $time") {
        fit_fail(422,'Choose a valid local meal time.');
    }
    if (!in_array($meal,['breakfast','lunch','dinner','snack'],true)) fit_fail(422,'Choose a meal type.');
    return compact('day','time','zone','meal') + [
        'restaurant'=>body_text($data['restaurant']??'',90),
        'title'=>body_text($data['title']??'',90),
        'notes'=>body_text($data['notes']??'',1000),
        'ingredients'=>fit_food_ingredients($data['ingredients']??[])
    ];
}

function fit_food_entry(string $owner,array $row): array
{
    $prefix="meal/$owner/{$row['id']}/{$row['version']}/{$row['meal_day']}";
    return json_decode(body_unpack($prefix,$row['details']),true,12,JSON_THROW_ON_ERROR);
}

function fit_food_list(PDO $db,string $owner,string $day): array
{
    // Do not load the image column when calculating the daily totals.
    $q=$db->prepare('SELECT id,version,meal_day,details FROM fit_food_entries WHERE owner=? AND meal_day=?');
    $q->execute([$owner,$day]);
    $entries=[];
    while ($row=$q->fetch()) $entries[]=fit_food_entry($owner,$row);
    usort($entries,static fn($a,$b)=>[$b['time'],$b['created'],$b['id']]<=>[$a['time'],$a['created'],$a['id']]);
    $dates=$db->prepare('SELECT DISTINCT meal_day FROM fit_food_entries WHERE owner=? ORDER BY meal_day DESC LIMIT 90');
    $dates->execute([$owner]);
    return ['entries'=>$entries,'days'=>$dates->fetchAll(PDO::FETCH_COLUMN),
        'nutritionDelivery'=>fit_nutrition_row29($db,$owner,$day)['delivery']??'off',
        'library'=>diary29_cards($db,$owner,'library'),'plans'=>diary29_cards($db,$owner,'plan'),
        'goals'=>(object)diary29_read($db,$owner,'settings','goals'),
        'pantry'=>diary29_read($db,$owner,'settings','pantry'),
        'waterMl'=>diary29_read($db,$owner,'water',$day)['waterMl']??0];
}

// Called only while the current member is locked and the revision is current.
function fit_food_save(PDO $db,string $owner,array $fields,?array $row,bool $changePhoto,?string $jpeg,callable $fail): array
{
    $id=$fields['id'];
    $previous=$row?fit_food_entry($owner,$row):null;
    if (!$row || $fields['day']!==$row['meal_day']) {
        $count=fit_row('SELECT COUNT(*) AS n FROM fit_food_entries WHERE owner=? AND meal_day=?',[$owner,$fields['day']]);
        if ((int)$count['n']>=100) $fail(409,'The diary allows up to 100 meals per day.');
    }
    // Omitted photo keeps the original. An explicit null removes it.
    $bytes=$changePhoto?strlen($jpeg??''):(int)($row['photo_bytes']??0);
    if (!$bytes && !$fields['ingredients'] && empty($fields['views'])) $fail(422,'Add a photo or at least one ingredient.');
    if ($jpeg!==null) diary29_quota($db,$owner,$id,$bytes,$fail);
    if (!$changePhoto) {
        $fields['photoRole']=$previous['photoRole']??'before';
        $fields['capturedAt']=$previous['capturedAt']??null;
    }
    $now=(int)floor(microtime(true)*1000);
    $entry=$fields+['created'=>$previous['created']??$now,'updated'=>$now,
        'hasPhoto'=>$bytes>0,'photoAt'=>$changePhoto?($bytes?$now:null):($previous['photoAt']??null)];
    $prefix="meal/$owner/$id/{$entry['version']}/{$entry['day']}";
    $sealed=body_pack($prefix,json_encode($entry,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE));
    $image=$jpeg===null?null:body_pack("meal-photo/$owner/$id/$now",$jpeg);
    if (!$row) {
        $db->prepare('INSERT INTO fit_food_entries(owner,id,version,meal_day,photo_bytes,details,image) VALUES(?,?,1,?,?,?,?)')
            ->execute([$owner,$id,$entry['day'],$bytes,$sealed,$image]);
    } else {
        $columns=$changePhoto?', image=?':'';
        $args=[$entry['version'],$entry['day'],$bytes,$sealed];
        if ($changePhoto) $args[]=$image;
        $db->prepare("UPDATE fit_food_entries SET version=?,meal_day=?,photo_bytes=?,details=?$columns WHERE owner=? AND id=?")
            ->execute([...$args,$owner,$id]);
    }
    return $entry;
}

// The phone can request an empty editor. It cannot authenticate a member,
// choose an account, read diary data or add a meal on the member's behalf.
function fit_food_phone(array $data, string $owner): never
{
    $proof=$data['proof']??null;
    $denied='Open Upload Meal again on your connected phone and sign in to the matching Fitness account.';
    if (array_diff(array_keys($data),['account','proof']) || !is_string($proof) ||
        !preg_match('/^[0-9]{10}\\.[a-f0-9]{32}\\.[a-f0-9]{64}$/D',$proof)) {
        fit_fail(422,$denied);
    }
    require_once __DIR__.'/fitness-reports.php';
    $member=fit_current();
    $id=filter_var($member['vp3_id']??null,FILTER_VALIDATE_INT);
    if (($member['id']??null)!==$owner || !$id || $id<1 || !($client=fit_vp3_client())) fit_fail(403,$denied);
    fit_rate_limit('meal-open',20,60,$owner);
    try {
        // Send only the opaque invitation and linked subject via the signed
        // channel. Neither workout consent nor a specialist slot is required.
        $result=fit_report_remote($client['client_secret'],$id,'meal',['proof'=>$proof]);
    } catch (Throwable $e) {
        fit_fail(503,'Could not reach VP3. Return to your phone and try Upload Meal again.');
    }
    if (($result['state']??null)!=='ready') fit_fail(403,$denied);
    fit_ok(['ready'=>true]);
}

function fitness_food(string $action,array $data): never
{
    require_once __DIR__.'/fitness-body.php';
    $owner=fit_user()['id'];
    if (($data['account']??null)!==$owner) fit_fail(403,'Account changed. Reopen Food & Diet.');
    if ($action==='food-phone') fit_food_phone($data,$owner);
    $card=['id','version','name','kind','ingredients','servings','yieldGrams','restaurant','meal'];
    $allowed=[
        'food-list'=>['day'],'food-range'=>['from','to'],'food-photo'=>['id','version','view'],
        'food-stage'=>['id','version','view','photo'],'food-delete'=>['id','version','schema'],
        'food-save'=>['id','version','day','time','zone','meal','title','notes','ingredients','photo',
            'schema','requestId','restaurant','views','photoRole','capturedAt'],
        'food-library-save'=>$card,'food-library-delete'=>['id','version'],
        'food-plan-save'=>[...$card,'day','source','count','leftovers'],'food-plan-delete'=>['id','version'],
        'food-water'=>['waterMl','day'],'food-goals'=>['goals'],'food-pantry'=>['items']
    ];
    if (!isset($allowed[$action])) fit_fail(404,'Unknown diary action.');
    if (array_diff(array_keys($data),['account'],$allowed[$action])) fit_fail(422,'Check the diary fields.');
    $id=$data['id']??null;
    $version=$data['version']??null;
    $record=in_array($action,['food-stage','food-save','food-photo','food-delete'],true);
    if ($record) {
        diary29_id($id);
        if (!is_int($version)||$version<(in_array($action,['food-stage','food-save'],true)?0:1)) fit_fail(422,'Check the meal version.');
    }
    if ($action==='food-save') {
        $fields=fit_food_fields($data)+['id'=>$id,'version'=>$version+1];
        $changePhoto=array_key_exists('photo',$data);
        $jpeg=isset($data['photo'])?body_jpeg($data['photo']):null;
        $fields['photoRole']=diary29_role($data['photoRole']??'before');
        $fields['capturedAt']=$jpeg!==null?diary29_stamp($data['capturedAt']??null):null;
        if (isset($data['requestId'])) {
            diary29_id($data['requestId']);
            $fields['receipt']=hash('sha256',json_encode($data,JSON_THROW_ON_ERROR));
        }
    }
    if ($action==='food-stage') $jpeg=body_jpeg($data['photo']??null);
    $db=fit_db();
    fit_food_prepare($db);
    $mysql=fit_mysql();
    $write=!in_array($action,['food-list','food-photo','food-range'],true);
    $finish=static function(bool $commit) use ($db,$mysql): void {
        if (!$mysql) $db->exec($commit?'COMMIT':'ROLLBACK');
        elseif ($commit) $db->commit();
        elseif ($db->inTransaction()) $db->rollBack();
    };
    $fail=static function(int $code,string $message) use ($finish): never {
        $finish(false);
        fit_fail($code,$message);
    };
    if ($mysql) $db->beginTransaction();
    else $db->exec($write?'BEGIN IMMEDIATE':'BEGIN');
    $changed=[];
    try {
        if ($mysql && $write) fit_row('SELECT id FROM fit_users WHERE id=? FOR UPDATE',[$owner]);
        if ((fit_current()['id']??null)!==$owner) $fail(401,'Sign in to Fitness again.');
        if ($write) $db->prepare('DELETE FROM fit_food_views29 WHERE owner=? AND staged>0 AND staged<?')->execute([$owner,time()-86400]);
        if ($action==='food-list') {
            $out=fit_food_list($db,$owner,fit_food_day($data['day']??null));
        } elseif ($action==='food-range') {
            $out=['days'=>diary29_range($db,$owner,fit_food_day($data['from']??null),fit_food_day($data['to']??null)),
                'goals'=>(object)diary29_read($db,$owner,'settings','goals')];
        } elseif (!$record) {
            $out=diary29_document($db,$owner,$action,$data,$fail);
            if ($action==='food-water') $changed[]=$data['day'];
        } else {
            $row=fit_row('SELECT id,version,meal_day,details,photo_bytes FROM fit_food_entries WHERE owner=? AND id=?',[$owner,$id]);
            $previous=$row?fit_food_entry($owner,$row):[];
            if (!$row && ($version!==0||diary29_read($db,$owner,'removed',$id))) $fail(404,'Meal unavailable.');
            if ($row && (int)$row['version']!==$version) {
                if ($action==='food-save' && isset($fields['receipt']) && ($previous['receipt']??'')===$fields['receipt']) {
                    $finish(true);fit_ok(['entry'=>$previous]);
                }
                // An interrupted retry may re-send an already finalized attachment.
                if ($action!=='food-stage'||!in_array($data['view']??null,array_column($previous['views']??[],'id'),true))
                    $fail(409,'This meal changed. Reopen the diary to review the latest version.');
            }
            if ($action==='food-stage') {
                $out=diary29_stage($db,$owner,$id,diary29_id($data['view']??null),$jpeg,$fail);
            } elseif ($action==='food-photo') {
                if (isset($data['view'])) {
                    $view=diary29_id($data['view']);
                    if (!in_array($view,array_column($previous['views']??[],'id'),true)) $fail(404,'Meal photo unavailable.');
                    $image=fit_row('SELECT image FROM fit_food_views29 WHERE owner=? AND meal=? AND id=? AND staged=0',[$owner,$id,$view])['image'];
                    $jpeg=body_unpack("angle/$owner/$id/$view",$image);
                } else {
                    if (!$previous['hasPhoto']) $fail(404,'Meal photo unavailable.');
                    $image=fit_row('SELECT image FROM fit_food_entries WHERE owner=? AND id=?',[$owner,$id])['image'];
                    $jpeg=body_unpack("meal-photo/$owner/$id/{$previous['photoAt']}",$image);
                }
                $out=['data'=>'data:image/jpeg;base64,'.base64_encode($jpeg)];
            } else {
                if (($previous['schema']??0)>=29 && ($data['schema']??0)!==29) $fail(409,'Refresh Fitness before changing an R29 meal.');
                if ($row) $changed[]=$row['meal_day'];
                if ($action==='food-delete') {
                    $db->prepare('DELETE FROM fit_food_views29 WHERE owner=? AND meal=?')->execute([$owner,$id]);
                    $db->prepare('DELETE FROM fit_food_entries WHERE owner=? AND id=?')->execute([$owner,$id]);
                    // Remember only a deleted random ID so delayed offline saves cannot resurrect it.
                    diary29_write($db,$owner,'removed',$id,['removed'=>true]);
                    $out=[];
                } else {
                    if (($data['schema']??null)===29) $fields['schema']=29;
                    $fields['views']=diary29_bind($db,$owner,$id,$data['views']??($previous['views']??[]),$fail);
                    $out=['entry'=>fit_food_save($db,$owner,$fields,$row,$changePhoto,$jpeg,$fail)];
                    $changed[]=$fields['day'];
                }
            }
        }
        foreach (array_unique($changed) as $d) fit_nutrition_changed29($db,$owner,$d);
        $finish(true);
    } catch (Throwable $e) {
        $finish(false);
        throw $e;
    }
    if ($changed) fit_nutrition_flush29($db,$owner);
    fit_ok($out);
}
