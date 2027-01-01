<?php
declare(strict_types=1);
if (!defined('FITNESS_API')) { http_response_code(404); exit; }

// This shop takes requests only. No payment data or client-supplied price
// enters the order. Names and prices are copied from the catalog on submission.
const FIT_SHOP_PRODUCTS = ['frame'=>'Frame + ball', 'chair'=>'Incline chair'];
const FIT_SHOP_KINDS = ['order','appointment','inquiry'];
const FIT_SHOP_STATES = ['new','contacted','confirmed','completed','closed'];
const FIT_SHOP_PAGE = 20;
const FIT_SHOP_SLOT = 1800;

function fit_shop_definitions(bool $mysql=true): array
{
    $id=$mysql?'CHAR(32) CHARACTER SET ascii COLLATE ascii_bin':'TEXT';
    $sealed=$mysql?'MEDIUMTEXT CHARACTER SET ascii COLLATE ascii_bin':'TEXT';
    $indexes=$mysql?', INDEX shop_owner (owner,created), INDEX shop_created (created,id),
            INDEX shop_status (status,kind), INDEX shop_slot (slot_time)':'';
    return [
        'fit_shop_catalog'=>"
            id INT NOT NULL PRIMARY KEY, revision INT NOT NULL,
            products TEXT NOT NULL",
        'fit_shop_requests'=>"
            id $id NOT NULL PRIMARY KEY, owner $id NULL,
            kind VARCHAR(16) NOT NULL, status VARCHAR(16) NOT NULL,
            created BIGINT NOT NULL, updated BIGINT NOT NULL,
            version INT NOT NULL, slot_time BIGINT NULL, sealed $sealed NOT NULL,
            FOREIGN KEY (owner) REFERENCES fit_users (id) ON DELETE SET NULL $indexes"
    ];
}

function fit_shop_prepare(PDO $db): void
{
    $mysql=fit_mysql();
    $tables=fit_shop_definitions($mysql);
    if ($mysql) {
        // Existing installations can upgrade on first use. Avoid subsequent DDL.
        $found=$db->query("SHOW TABLES LIKE 'fit_shop_%'")->fetchAll(PDO::FETCH_COLUMN);
        $tables=array_diff_key($tables,array_flip($found));
    }
    foreach ($tables as $table=>$definition) {
        $engine=$mysql?' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci':'';
        $db->exec("CREATE TABLE IF NOT EXISTS $table ($definition)$engine");
    }
    if (!$mysql) {
        $db->exec('CREATE INDEX IF NOT EXISTS shop_owner ON fit_shop_requests(owner,created)');
        $db->exec('CREATE INDEX IF NOT EXISTS shop_created ON fit_shop_requests(created,id)');
        $db->exec('CREATE INDEX IF NOT EXISTS shop_slot ON fit_shop_requests(slot_time)');
    }
    if (!$db->query('SELECT 1 FROM fit_shop_catalog WHERE id=1')->fetchColumn()) {
        $products=[];
        foreach (FIT_SHOP_PRODUCTS as $id=>$name) {
            $products[]=['id'=>$id,'name'=>$name,'available'=>true,'cents'=>null];
        }
        try {
            $db->prepare('INSERT INTO fit_shop_catalog(id,revision,products) VALUES(1,1,?)')
               ->execute([json_encode($products,JSON_THROW_ON_ERROR)]);
        } catch (PDOException $e) {
            if (!fit_duplicate($e)) throw $e;
        }
    }
}

function fit_shop_catalog(bool $lock=false): array
{
    $db=fit_db();
    if ($lock) {
        // Serialize price changes, request deduplication and overlapping
        // appointment checks. All writers acquire this single lock first.
        $db->beginTransaction();
        if (!fit_mysql()) $db->exec('UPDATE fit_shop_catalog SET revision=revision WHERE id=1');
    }
    $row=fit_row('SELECT products, revision FROM fit_shop_catalog WHERE id=1'.($lock&&fit_mysql()?' FOR UPDATE':''));
    return ['products'=>json_decode($row['products'],true,8,JSON_THROW_ON_ERROR),'revision'=>(int)$row['revision']];
}

function fit_shop_conflict(string $message): never
{
    if (fit_db()->inTransaction()) fit_db()->rollBack();
    fit_fail(409,$message);
}

function fit_shop_settings(array $data): never
{
    $changes=$data['products']??null;
    if (!is_array($changes) || !array_is_list($changes) || count($changes)!==count(FIT_SHOP_PRODUCTS)) {
        fit_fail(422,'Include both equipment options.');
    }
    $byId=[];
    foreach ($changes as $item) {
        $id=$item['id']??null;
        $cents=$item['cents']??null;
        if (!is_string($id) || !isset(FIT_SHOP_PRODUCTS[$id]) || isset($byId[$id])
            || !is_bool($item['available']??null) || !array_key_exists('cents',$item)
            || ($cents!==null && (!is_int($cents) || $cents<0 || $cents>99999999))) {
            fit_fail(422,'Choose availability and a valid price for each item, or leave the price blank for quotes.');
        }
        $byId[$id]=['id'=>$id,'name'=>FIT_SHOP_PRODUCTS[$id],'cents'=>$cents,'available'=>$item['available']];
    }
    $products=array_values(array_replace(FIT_SHOP_PRODUCTS,$byId));
    $catalog=fit_shop_catalog(true);
    if (($data['revision']??null)!==$catalog['revision']) fit_shop_conflict('Another admin changed the catalog. Refresh and try again.');
    $db=fit_db();
    $db->prepare('UPDATE fit_shop_catalog SET revision=revision+1,products=? WHERE id=1')
       ->execute([json_encode($products,JSON_THROW_ON_ERROR)]);
    $db->commit();
    fit_ok(['products'=>$products,'revision'=>$catalog['revision']+1]);
}

function fit_shop_text(mixed $value,int $max,string $label): string
{
    if (!is_string($value) || strlen($value)>4*$max ||
        preg_match('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u',$value) ||
        preg_match_all('/./us',$value)>$max) {
        fit_fail(422,"$label must be at most $max characters.");
    }
    return trim($value);
}

function fit_shop_details(array $data): array
{
    $kind=$data['kind']??'';
    if (!in_array($kind,FIT_SHOP_KINDS,true)) fit_fail(422,'Choose an order, appointment or inquiry.');
    if (($data['website']??'')!=='' || !is_string($data['token']??null) ||
        !preg_match('/^[0-9a-f]{32}$/iD',$data['token'])) fit_fail(422,'Refresh the form and try again.');
    if (array_diff(array_keys($data),['kind','name','email','phone','message','items','requestedAt','timezone','revision','token','website'])) {
        fit_fail(422,'Only submit the fields on this form.');
    }
    $name=fit_name($data['name']??null);
    $email=fit_email($data['email']??null);
    $phone=fit_shop_text($data['phone']??'',40,'Phone number');
    if ($phone!=='' && (!preg_match('/^[0-9+(). #xX-]+$/D',$phone) || preg_match_all('/[0-9]/',$phone)<7)) {
        fit_fail(422,'Enter a valid phone number or leave it blank.');
    }
    $message=fit_shop_text($data['message']??'',2000,'Message');
    if ($kind==='inquiry' && $message==='') fit_fail(422,'Include a question or message.');
    $requestedAt=$data['requestedAt']??null;
    $timezone=$data['timezone']??'';
    if ($kind==='appointment') {
        if (!is_int($requestedAt) || $requestedAt%60!==0 || !is_string($timezone) ||
            !in_array($timezone,DateTimeZone::listIdentifiers(DateTimeZone::ALL_WITH_BC),true)) {
            fit_fail(422,'Choose an appointment time and a valid time zone.');
        }
    } else {
        if ($requestedAt!==null) fit_fail(422,'Only appointments have a requested time.');
        $timezone='';
    }
    $items=$data['items']??[];
    if (!is_array($items) || !array_is_list($items) || count($items)>count(FIT_SHOP_PRODUCTS) || ($kind==='order' && !$items)) {
        fit_fail(422,'Select the equipment you want to request.');
    }
    $quantities=[];
    foreach ($items as $item) {
        $id=$item['id']??null;
        $qty=$item['qty']??null;
        if (!is_string($id) || !isset(FIT_SHOP_PRODUCTS[$id]) || isset($quantities[$id]) ||
            !is_int($qty) || $qty<1 || $qty>99 || array_diff(array_keys($item),['id','qty'])) {
            fit_fail(422,'Choose each item once with a quantity from 1 to 99.');
        }
        $quantities[$id]=$qty;
    }
    ksort($quantities);
    return compact('name','email','phone','message','requestedAt','timezone','kind','quantities');
}

function fit_shop_open(array $row): array
{
    $record=json_decode(fit_open($row['sealed']),true,12,JSON_THROW_ON_ERROR);
    if (($record['id']??null)!==$row['id']) throw new RuntimeException('Unexpected request');
    return $record;
}

function fit_shop_receipt(array $record): never
{
    fit_ok(['id'=>$record['id'],'kind'=>$record['kind'],'totalCents'=>$record['totalCents']]);
}

function fit_shop_submit(array $data,?string $owner,string $scope): never
{
    fit_rate_limit('shop-submit',30,900);
    $record=fit_shop_details($data);
    $kind=$record['kind'];
    // A retried request in this session (or from this signed-in account)
    // returns its original receipt, including the original price snapshot.
    $id=substr(hash_hmac('sha256',"shop-v1\0".$scope."\0".strtolower($data['token']),fit_key()),0,32);
    $digest=hash('sha256',json_encode($record,JSON_THROW_ON_ERROR));
    $db=fit_db();
    $catalog=fit_shop_catalog(true);
    $prior=fit_row('SELECT id,sealed FROM fit_shop_requests WHERE id=?',[$id]);
    if ($prior) {
        $db->commit();
        $original=fit_shop_open($prior);
        if ($original['digest']!==$digest) fit_shop_conflict('This form has already been sent. Start a new request.');
        fit_shop_receipt($original);
    }
    if ($kind==='order' && ($data['revision']??null)!==$catalog['revision']) {
        fit_shop_conflict('The equipment catalog changed. Review the latest prices before sending.');
    }
    $now=time();
    if ($kind==='appointment' && ($record['requestedAt']<=$now || $record['requestedAt']>$now+366*86400)) {
        $db->rollBack();
        fit_fail(422,'Choose a future appointment within the next year.');
    }
    $items=[];
    $totalCents=$kind==='order'?0:null;
    foreach ($catalog['products'] as $product) {
        $qty=$record['quantities'][$product['id']]??0;
        if (!$qty) continue;
        if ($kind==='order' && !$product['available']) fit_shop_conflict('That equipment is unavailable. Review your cart.');
        $items[]=['id'=>$product['id'],'name'=>$product['name'],'qty'=>$qty,'cents'=>$product['cents']];
        if ($product['cents']===null) $totalCents=null;
        if ($totalCents!==null) $totalCents+=$qty*$product['cents'];
    }
    unset($record['quantities']);
    $record+=compact('id','digest','items','totalCents')+['notes'=>'','followUp'=>''];
    fit_rate_limit('shop-contact',6,3600,$record['email']);
    $db->prepare("INSERT INTO fit_shop_requests (id,owner,kind,status,created,updated,version,sealed)
        VALUES (?,?,?,'new',?,?,1,?)")->execute([$id,$owner,$kind,$now,$now,fit_seal(json_encode($record,JSON_THROW_ON_ERROR))]);
    $db->commit();
    fit_shop_receipt($record);
}

function fit_shop_view(array $row,bool $admin): array
{
    $out=fit_shop_open($row);
    unset($out['digest']);
    if (!$admin) unset($out['notes'],$out['followUp']);
    else $out['version']=(int)$row['version'];
    return $out+['status'=>$row['status'],'created'=>(int)$row['created'],'updated'=>(int)$row['updated']];
}

function fit_shop_list(array $data,?string $owner): never
{
    $db=fit_db();
    $page=$data['page']??0;
    if (!is_int($page) || $page<0 || $page>1000000) fit_fail(422,'Choose a valid page.');
    $offset=$page*FIT_SHOP_PAGE;
    $filters=[];
    $bind=[];
    $search='';
    $admin=$owner===null;
    if ($admin) {
        foreach (['kind'=>FIT_SHOP_KINDS,'status'=>FIT_SHOP_STATES] as $key=>$options) {
            $value=$data[$key]??'';
            if ($value==='') continue;
            if (!in_array($value,$options,true)) fit_fail(422,'Unknown request filter.');
            $filters[]="$key=?";
            $bind[]=$value;
        }
        $search=fit_shop_text($data['search']??'',128,'Search');
    } else {
        $filters[]='owner=?';
        $bind[]=$owner;
    }
    $where=$filters?' WHERE '.implode(' AND ',$filters):'';
    $sql='SELECT * FROM fit_shop_requests'.$where.' ORDER BY created DESC,id DESC';
    $total=0;
    $rows=[];
    if ($search==='') {
        $total=(int)fit_row('SELECT COUNT(*) AS n FROM fit_shop_requests'.$where,$bind)['n'];
        $sql.=' LIMIT '.FIT_SHOP_PAGE.' OFFSET '.$offset;
    }
    // Personal information and staff notes stay encrypted in the database.
    // Only the admin search path opens matching kinds/statuses for text search.
    $q=$db->prepare($sql);
    $q->execute($bind);
    while ($item=$q->fetch()) {
        $row=fit_shop_view($item,$admin);
        if ($search!=='') {
            $match=implode("\n",[$row['id'],$row['name'],$row['email'],$row['phone'],$row['message'],
                $row['notes'],implode(' ',array_column($row['items'],'name'))]);
            if (!preg_match('~'.preg_quote($search,'~').'~iu',$match)) continue;
            if ($total++<$offset || count($rows)>=FIT_SHOP_PAGE) continue;
        }
        $rows[]=$row;
    }
    $result=compact('page','total','rows');
    if ($admin) {
        $counts=fit_row("SELECT COUNT(*) AS active_count,
            SUM(CASE WHEN status='new' THEN 1 ELSE 0 END) AS new_count,
            SUM(CASE WHEN kind='appointment' THEN 1 ELSE 0 END) AS appointment_count
            FROM fit_shop_requests WHERE status NOT IN ('completed','closed')");
        $result['counts']=['new'=>(int)$counts['new_count'],'open'=>(int)$counts['active_count'],
            'appointments'=>(int)$counts['appointment_count']];
    }
    fit_ok($result);
}

function fit_shop_update(array $data): never
{
    $id=$data['id']??'';
    $status=$data['status']??'';
    $version=$data['version']??null;
    $followUp=$data['followUp']??null;
    if (!is_string($id) || !preg_match('/^[a-f0-9]{32}$/D',$id) || !is_int($version) ||
        !in_array($status,FIT_SHOP_STATES,true)) fit_fail(422,'Select a request and valid status.');
    if ($followUp!=='' && (!is_string($followUp) || !preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D',$followUp,$parts)
        || !checkdate((int)$parts[2],(int)$parts[3],(int)$parts[1]))) fit_fail(422,'Enter a valid follow-up date.');
    $notes=fit_shop_text($data['notes']??null,4000,'Internal notes');
    $db=fit_db();
    fit_shop_catalog(true);
    $current=fit_row('SELECT * FROM fit_shop_requests WHERE id=?',[$id]);
    if (!$current || (int)$current['version']!==$version) fit_shop_conflict('This request changed. Refresh before saving.');
    $record=fit_shop_open($current);
    $record['notes']=$notes;
    $record['followUp']=$followUp;
    $slot=null;
    $now=time();
    if ($status==='confirmed' && $current['kind']==='appointment') {
        $slot=$record['requestedAt'];
        if ($slot<=$now && $current['status']!=='confirmed') fit_shop_conflict('That appointment is already in the past.');
        if (fit_row('SELECT id FROM fit_shop_requests WHERE id<>? AND slot_time>? AND slot_time<? LIMIT 1',
            [$id,$slot-FIT_SHOP_SLOT,$slot+FIT_SHOP_SLOT])) {
            fit_shop_conflict('The admin already has an appointment in this 30-minute window.');
        }
    }
    $sealed=fit_seal(json_encode($record,JSON_THROW_ON_ERROR));
    $q=$db->prepare('UPDATE fit_shop_requests SET sealed=?,slot_time=?,status=?,version=version+1,updated=? WHERE id=? AND version=?');
    $q->execute([$sealed,$slot,$status,$now,$id,$version]);
    if ($q->rowCount()!==1) fit_shop_conflict('This request changed. Refresh before saving.');
    $row=fit_row('SELECT * FROM fit_shop_requests WHERE id=?',[$id]);
    $db->commit();
    fit_ok(['row'=>fit_shop_view($row,true)]);
}

function fitness_shop(string $action,array $data): never
{
    $owner=null;
    if (in_array($action,['shop-settings','shop-list','shop-update'],true)) fit_admin();
    elseif ($action==='shop-mine') $owner=fit_user()['id'];
    elseif ($action==='shop-submit') $owner=fit_current()['id']??null;
    elseif ($action!=='shop-catalog') fit_fail(404,'Unknown shop action.');
    $scope=$owner===null?'guest:'.session_id():'member:'.$owner;
    session_write_close();
    fit_shop_prepare(fit_db());
    switch ($action) {
        case 'shop-catalog': fit_ok(fit_shop_catalog());
        case 'shop-settings': fit_shop_settings($data);
        case 'shop-submit': fit_shop_submit($data,$owner,$scope);
        case 'shop-list': fit_shop_list($data,null);
        case 'shop-mine': fit_shop_list($data,$owner);
        case 'shop-update': fit_shop_update($data);
    }
    fit_fail(404,'Unknown shop action.');
}
