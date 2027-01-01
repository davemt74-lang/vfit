<?php
declare(strict_types=1);
if (!defined('FITNESS_API')) { http_response_code(404); exit; }

// Additive migration. R28 rows and their original authenticated image keys stay intact.
function diary29_definitions(string $id,string $sealed): array
{
    return [
        'fit_food_docs29'=>"owner $id NOT NULL, bucket VARCHAR(16) NOT NULL, id $id NOT NULL,
          version BIGINT NOT NULL, payload $sealed NOT NULL, PRIMARY KEY(owner,bucket,id),
          FOREIGN KEY(owner) REFERENCES fit_users(id) ON DELETE CASCADE",
        'fit_food_views29'=>"owner $id NOT NULL, meal $id NOT NULL, id $id NOT NULL,
          staged BIGINT NOT NULL, bytes INT NOT NULL, image $sealed NOT NULL,
          PRIMARY KEY(owner,meal,id), FOREIGN KEY(owner) REFERENCES fit_users(id) ON DELETE CASCADE"
    ];
}
function diary29_id(mixed $value): string
{
    if (!is_string($value)||!preg_match('/^[a-f0-9]{32}$/D',$value)) fit_fail(422,'Check the diary identifier.');
    return $value;
}
function diary29_number(mixed $value,float $max,float $min=0): float|int
{
    if ((!is_float($value)&&!is_int($value))||!is_finite($value)||$value<$min||$value>$max)
        fit_fail(422,"Enter a value from $min to $max.");
    return $value;
}
function diary29_role(mixed $value):string
{
    if (!in_array($value,['before','after','angle','label'],true)) fit_fail(422,'Select a photo type.');
    return $value;
}
function diary29_stamp(mixed $value):?int
{
    if ($value===null) return null;
    if (!is_int($value)||$value<0||$value>(time()+86400)*1000) fit_fail(422,'Check the photo date.');
    return $value;
}
function diary29_read(PDO $db,string $owner,string $bucket,?string $key=null):array
{
    $q=$db->prepare('SELECT id,version,payload FROM fit_food_docs29 WHERE owner=? AND bucket=?'.($key===null?'':' AND id=?'));
    $q->execute($key===null?[$owner,$bucket]:[$owner,$bucket,$key]);
    $out=[];
    while ($r=$q->fetch(PDO::FETCH_ASSOC)) {
        $id=rtrim($r['id']);
        $out[$id]=json_decode(body_unpack("r29/$owner/$bucket/$id/{$r['version']}",$r['payload']),true,16,JSON_THROW_ON_ERROR);
    }
    return $key===null?$out:($out[$key]??[]);
}
function diary29_write(PDO $db,string $owner,string $bucket,string $id,array $value):void
{
    $v=$value['version']??1;
    $blob=body_pack("r29/$owner/$bucket/$id/$v",json_encode($value,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE));
    $db->prepare('REPLACE INTO fit_food_docs29(owner,bucket,id,version,payload) VALUES(?,?,?,?,?)')->execute([$owner,$bucket,$id,$v,$blob]);
}
function diary29_cards(PDO $db,string $owner,string $bucket):array
{
    $cards=array_values(diary29_read($db,$owner,$bucket));
    usort($cards,static fn($a,$b)=>$b['updated']<=>$a['updated']);
    return $cards;
}
function diary29_card(array $data,string $bucket):array
{
    $name=body_text($data['name']??'',90);
    $ingredients=fit_food_ingredients($data['ingredients']??[]);
    $kind=$data['kind']??'meal';
    $meal=$data['meal']??'snack';
    if (!$name||!$ingredients||!in_array($kind,['food','recipe','meal'],true)
        ||!in_array($meal,['breakfast','lunch','dinner','snack'],true)) fit_fail(422,'Name the meal and add ingredients.');
    $restaurant=body_text($data['restaurant']??'',90);
    $servings=diary29_number($data['servings']??1,10000,0.001);
    $yieldGrams=diary29_number($data['yieldGrams']??array_sum(array_column($ingredients,'grams')),400000);
    $result=compact('name','ingredients','kind','meal','restaurant','servings','yieldGrams');
    if ($bucket==='plan') {
        $result['day']=fit_food_day($data['day']??null);
        $result['count']=diary29_number($data['count']??1,1000,.001);
        $result['leftovers']=($data['leftovers']??false)===true;
        $result['source']=body_text($data['source']??'',160);
    }
    return $result;
}
function diary29_document(PDO $db,string $owner,string $action,array $data,callable $fail):array
{
    if ($action==='food-water') {
        $day=fit_food_day($data['day']??null);
        $waterMl=diary29_number($data['waterMl']??null,100000);
        if ($waterMl>0) diary29_write($db,$owner,'water',$day,compact('waterMl'));
        else $db->prepare("DELETE FROM fit_food_docs29 WHERE owner=? AND bucket='water' AND id=?")->execute([$owner,$day]);
        return compact('waterMl');
    }
    if ($action==='food-goals') {
        $goals=$data['goals']??null;
        $limits=FIT_FOOD_LIMITS+['waterMl'=>100000];
        if (!is_array($goals)||array_diff_key($goals,$limits)) $fail(422,'Check goal names.');
        foreach ($goals as $v) if ($v!==null) diary29_number($v,1000000);
        diary29_write($db,$owner,'settings','goals',$goals);
        return compact('goals');
    }
    if ($action==='food-pantry') {
        $items=$data['items']??null;
        if (!is_array($items)||!array_is_list($items)||count($items)>300) $fail(422,'Review up to 300 pantry items.');
        $items=array_map(static fn($i)=>['name'=>body_text($i['name']??'',90),'grams'=>diary29_number($i['grams']??null,1000000)],$items);
        diary29_write($db,$owner,'settings','pantry',$items);
        return compact('items');
    }
    $bucket=explode('-',$action)[1];
    $id=diary29_id($data['id']??null);
    $current=diary29_read($db,$owner,$bucket,$id);
    if (($current['version']??0)!==($data['version']??null)) $fail(409,'This item changed. Reopen Food & Diet.');
    if (str_ends_with($action,'-delete')) {
        if (!$current) $fail(404,'Item already removed.');
        $db->prepare('DELETE FROM fit_food_docs29 WHERE owner=? AND bucket=? AND id=?')->execute([$owner,$bucket,$id]);
        return [];
    }
    if (!$current && (int)fit_row('SELECT COUNT(*) AS n FROM fit_food_docs29 WHERE owner=? AND bucket=?',[$owner,$bucket])['n']>=300)
        $fail(409,'Remove an older item before saving more than 300.');
    $item=diary29_card($data,$bucket)+['id'=>$id,'version'=>$data['version']+1,'updated'=>(int)floor(microtime(true)*1000)];
    diary29_write($db,$owner,$bucket,$id,$item);
    return compact('item');
}
function diary29_empty(string $day):array
{
    return ['day'=>$day,'meals'=>0,'awaiting'=>0,'items'=>0,'waterMl'=>0,'drinkMl'=>0,
        'totals'=>array_fill_keys(array_keys(FIT_FOOD_LIMITS),['known'=>0,'value'=>null,'partial'=>false])];
}
function diary29_range(PDO $db,string $owner,string $from,string $to):array
{
    if ($from>$to||(new DateTimeImmutable($from))->diff(new DateTimeImmutable($to))->days>365) fit_fail(422,'Choose 1 to 366 days.');
    $days=[];
    $q=$db->prepare("SELECT id,version,payload FROM fit_food_docs29 WHERE owner=? AND bucket='water' AND id BETWEEN ? AND ?");
    $q->execute([$owner,$from,$to]);
    while ($row=$q->fetch()) {
        $d=rtrim($row['id']);
        $water=json_decode(body_unpack("r29/$owner/water/$d/{$row['version']}",$row['payload']),true,4,JSON_THROW_ON_ERROR);
        $days[$d]=diary29_empty($d);
        $days[$d]['waterMl']=$water['waterMl'];
    }
    // Keyset pagination bounds memory even for a fully logged year. Never read images.
    $cursor='';
    do {
        $q=$db->prepare('SELECT id,version,meal_day,details FROM fit_food_entries WHERE owner=? AND meal_day BETWEEN ? AND ? AND id>? ORDER BY id LIMIT 100');
        $q->execute([$owner,$from,$to,$cursor]);
        $n=0;
        while ($row=$q->fetch()) {
            ++$n;$cursor=$row['id'];$d=$row['meal_day'];
            $meal=fit_food_entry($owner,$row);
            $days[$d]??=diary29_empty($d);
            $val=&$days[$d];$val['meals']++;
            if (!$meal['ingredients']) $val['awaiting']++;
            foreach ($meal['ingredients']?:[[]] as $item) {
                $val['items']++;
                $val['drinkMl']+=$item['ml']??0;
                foreach ($val['totals'] as $key=>&$cell) {
                    if (isset($item[$key])||($item['grams']??null)===0) {
                        $cell['known']++;
                        $cell['value']=($cell['value']??0)+($item[$key]??0)*$item['grams']/100;
                    }
                }
                unset($cell);
            }
            unset($val);
        }
    } while ($n===100);
    foreach ($days as &$day) {
        foreach ($day['totals'] as &$cell) {
            $cell['partial']=$cell['known']>0&&$cell['known']<$day['items'];
            if ($cell['value']!==null) $cell['value']=round($cell['value'],6);
        }
        unset($cell);
    }
    unset($day);
    ksort($days);
    return array_values($days);
}
function fit_food_summary29(PDO $db,string $owner,string $day):array
{
    return diary29_range($db,$owner,$day,$day)[0]??diary29_empty($day);
}

function diary29_quota(PDO $db,string $owner,?string $exclude,int $add,callable $fail):void
{
    $mb=(int)getenv('FITNESS_FOOD_QUOTA_MB');
    $limit=($mb>0?min(1048576,$mb):256)*1048576;
    $used=fit_row('SELECT COALESCE(SUM(photo_bytes),0) AS used FROM fit_food_entries WHERE owner=? AND id<>?',[$owner,$exclude??''])['used'];
    $extra=fit_row('SELECT COALESCE(SUM(bytes),0) AS used FROM fit_food_views29 WHERE owner=?',[$owner])['used'];
    if ((int)$used+(int)$extra+$add>$limit) $fail(413,'Diary photo storage is full. Remove a photo or use a smaller image.');
}
function diary29_stage(PDO $db,string $owner,string $id,string $view,string $jpeg,callable $fail):array
{
    $key="angle/$owner/$id/$view";
    $prior=fit_row('SELECT image FROM fit_food_views29 WHERE owner=? AND meal=? AND id=?',[$owner,$id,$view]);
    if ($prior) {
        if (body_unpack($key,$prior['image'])!==$jpeg) $fail(409,'Retake this photo before saving it.');
        return ['view'=>$view];
    }
    $count=fit_row('SELECT COUNT(*) AS n FROM fit_food_views29 WHERE owner=? AND staged>0',[$owner]);
    if ($count['n']>=30) $fail(409,'Too many pending photos. Finish a pending upload or retry tomorrow.');
    diary29_quota($db,$owner,null,strlen($jpeg),$fail);
    $db->prepare('INSERT INTO fit_food_views29(owner,meal,id,staged,bytes,image) VALUES(?,?,?,?,?,?)')
        ->execute([$owner,$id,$view,time(),strlen($jpeg),body_pack($key,$jpeg)]);
    return ['view'=>$view];
}
function diary29_bind(PDO $db,string $owner,string $id,mixed $views,callable $fail):array
{
    if (!is_array($views)||!array_is_list($views)||count($views)>5) $fail(422,'Choose up to five additional photos.');
    $q=$db->prepare('SELECT id,staged FROM fit_food_views29 WHERE owner=? AND meal=?');
    $q->execute([$owner,$id]);$available=$q->fetchAll(PDO::FETCH_KEY_PAIR);
    $out=[];
    $old=fit_row('SELECT id,version,meal_day,details FROM fit_food_entries WHERE owner=? AND id=?',[$owner,$id]);
    $saved=$old?array_column(fit_food_entry($owner,$old)['views']??[],'photoAt','id'):[];
    foreach ($views as $v) {
        $view=diary29_id($v['id']??null);
        if (isset($out[$view])||!isset($available[$view])) $fail(409,'A photo is missing. Upload the view again.');
        $out[$view]=['id'=>$view,'photoAt'=>$saved[$view]??($available[$view]*1000),'role'=>diary29_role($v['role']??null),'capturedAt'=>diary29_stamp($v['capturedAt']??null)];
    }
    foreach ($available as $view=>$stage) {
        if (isset($out[$view]) && $stage>0) {
            $db->prepare('UPDATE fit_food_views29 SET staged=0 WHERE owner=? AND meal=? AND id=?')->execute([$owner,$id,$view]);
        } elseif (!isset($out[$view]) && (int)$stage===0) {
            $db->prepare('DELETE FROM fit_food_views29 WHERE owner=? AND meal=? AND id=?')->execute([$owner,$id,$view]);
        }
    }
    return array_values($out);
}
