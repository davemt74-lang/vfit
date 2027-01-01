<?php
declare(strict_types=1);
if (!defined('FITNESS_API')) { http_response_code(404); exit; }

// A per-day receipt and retry queue, never a separate copy of the diary.
// Revision numbers survive retraction to block delayed requests and replays.
function fit_nutrition_defs29(bool $mysql=true):array
{
    $id=$mysql?'CHAR(32) CHARACTER SET ascii COLLATE ascii_bin':'TEXT';
    return ['fit_nutrition29'=>"
        owner $id NOT NULL, meal_day CHAR(10) NOT NULL, binding CHAR(64) NOT NULL,
        zone_name VARCHAR(80) NOT NULL, revision BIGINT NOT NULL, delivery VARCHAR(10) NOT NULL,
        PRIMARY KEY(owner,meal_day), FOREIGN KEY(owner) REFERENCES fit_users(id) ON DELETE CASCADE"];
}

function fit_nutrition_prepare29(PDO $db):void
{
    $mysql=fit_mysql();
    if ($mysql && in_array('fit_nutrition29',$db->query("SHOW TABLES LIKE 'fit_nutrition29'")->fetchAll(PDO::FETCH_COLUMN),true)) return;
    $columns=fit_nutrition_defs29($mysql)['fit_nutrition29'];
    $engine=$mysql?' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci':'';
    $db->exec("CREATE TABLE IF NOT EXISTS fit_nutrition29 ($columns)$engine");
}

function fit_nutrition_row29(PDO $db,string $owner,string $day):array
{
    $q=$db->prepare('SELECT * FROM fit_nutrition29 WHERE owner=? AND meal_day=?');
    $q->execute([$owner,$day]);
    return $q->fetch(PDO::FETCH_ASSOC)?:[];
}

function fit_nutrition_binding29(array $user,string $approval):string
{
    return hash('sha256',implode('|',['nutrition29',$user['id'],$user['vp3_id'],$approval]));
}

function fit_nutrition_summary29(PDO $db,string $owner,string $day,string $zone,int $revision):array
{
    $s=fit_food_summary29($db,$owner,$day);
    $totals=[];
    foreach (['kcal','protein','carbs','fat','fiber','sugar','sodium'] as $key) {
        $v=$s['totals'][$key];
        $totals[$key]=['value'=>$v['value']===null?null:round($v['value'],2),
            'known'=>(int)$v['known'],'partial'=>(bool)$v['partial']];
    }
    return ['day'=>$day,'zone'=>$zone,'revision'=>$revision,'meals'=>(int)$s['meals'],'items'=>(int)$s['items'],
        'waterMl'=>(int)round($s['waterMl']),'drinkMl'=>(int)round($s['drinkMl']),'totals'=>$totals];
}

// Called once per affected date in the owner transaction, including both
// sides of a date move. Once removed a date must be previewed again.
function fit_nutrition_changed29(PDO $db,string $owner,string $day):void
{
    $row=fit_nutrition_row29($db,$owner,$day);
    if (!in_array($row['delivery']??'', ['sent','queued'],true)) return;
    $q=$db->prepare('SELECT 1 FROM fit_food_entries WHERE owner=? AND meal_day=? LIMIT 1');
    $q->execute([$owner,$day]);
    $action=$q->fetchColumn()?'queued':'remove';
    $db->prepare('UPDATE fit_nutrition29 SET delivery=?,revision=revision+1 WHERE owner=? AND meal_day=?')
        ->execute([$action,$owner,$day]);
}

function fit_nutrition_delivery29(PDO $db,array $row,string $delivery):void
{
    $db->prepare('UPDATE fit_nutrition29 SET delivery=? WHERE owner=? AND meal_day=? AND revision=? AND binding=?')
        ->execute([$delivery,$row['owner'],$row['meal_day'],$row['revision'],$row['binding']]);
}

// Only after commit. Bound network time for diary writes. Re-read the
// original approval before sending any revised values to a linked account.
function fit_nutrition_flush29(PDO $db,string $owner,?string $only=null):bool
{
    try {
        $q=$db->prepare("SELECT * FROM fit_nutrition29 WHERE owner=? AND delivery IN ('queued','remove')"
            .($only===null?'':' AND meal_day=?')." ORDER BY CASE WHEN delivery='remove' THEN 0 ELSE 1 END,meal_day LIMIT 2");
        $q->execute($only===null?[$owner]:[$owner,$only]);
        $rows=$q->fetchAll(PDO::FETCH_ASSOC);
        if (!$rows) return true;
        require_once __DIR__.'/fitness-reports.php';
        $user=fit_current();
        if (!$user || $user['id']!==$owner || !($id=filter_var($user['vp3_id'],FILTER_VALIDATE_INT)) || $id<1 || !($client=fit_vp3_client())) return false;
        $secret=$client['client_secret'];
        $request=static fn(string $url,array $form)=>fit_vp3_request($url,$form,null,2);
        $check=fit_report_remote($secret,$id,'nutrition-check',[],$request);
        $grant=$check['approval']??null;
        if (($check['state']??'')!=='ready'||!is_string($grant)||!preg_match('/^[a-f0-9]{48}$/D',$grant)) return false;
        $binding=fit_nutrition_binding29($user,$grant);
        $ok=true;
        foreach ($rows as $row) {
            if (!hash_equals($binding,$row['binding'])) {
                fit_nutrition_delivery29($db,$row,'off');
                $ok=false;
                continue;
            }
            $day=$row['meal_day'];
            $revision=(int)$row['revision'];
            $remove=$row['delivery']==='remove';
            $summary=$remove?compact('day','revision'):fit_nutrition_summary29($db,$owner,$day,$row['zone_name'],$revision);
            if (!$remove && !$summary['meals']) return false;
            if ($row!==fit_nutrition_row29($db,$owner,$day)) return false;
            $response=fit_report_remote($secret,$id,$remove?'nutrition-remove':'nutrition-send',
                ['approval'=>$grant,'summary'=>$summary],$request);
            if (($response['state']??'')!=='sent') return false;
            fit_nutrition_delivery29($db,$row,$remove?'off':'sent');
        }
        return $ok;
    } catch (Throwable $e) {
        // The diary write has committed. Leave the exact revision pending.
        return false;
    }
}

function fit_nutrition_request29(PDO $db,array $user,string $action,array $data):never
{
    $owner=$user['id'];
    $op=substr($action,strlen('reports-nutrition-'));
    if (!in_array($op,['status','preview','send','remove','retry'],true)) fit_fail(404,'Unknown nutrition action.');
    if (array_diff(array_keys($data),['account','day','zone','preview','confirm','revision'])) fit_fail(422,'Check nutrition report fields.');
    $day=fit_food_day($data['day']??null);
    $zone=$data['zone']??'UTC';
    if (!is_string($zone)||!in_array($zone,DateTimeZone::listIdentifiers(DateTimeZone::ALL_WITH_BC),true)) fit_fail(422,'Check the reporting time zone.');
    fit_food_prepare($db);
    $id=filter_var($user['vp3_id'],FILTER_VALIDATE_INT);
    if (!$id||$id<1||!($client=fit_vp3_client())) fit_fail(409,'Link VP3 in My account before sharing nutrition.');
    fit_rate_limit('nutrition',40,60,$owner);
    $secret=$client['client_secret'];
    try {
        $check=fit_report_remote($secret,$id,'nutrition-check',[],static fn($path,$form)=>fit_vp3_request($path,$form,null,4));
    } catch (Throwable $e) {
        fit_fail(502,'Nutrition reporting unavailable. Your diary is still available.');
    }
    $state=$check['state']??'';
    $grant=$check['approval']??null;
    if ($state!=='ready'||!is_string($grant)||!preg_match('/^[a-f0-9]{48}$/D',$grant)) {
        fit_ok(['state'=>in_array($state,['locked','disconnected','consent'],true)?$state:'unavailable']);
    }
    $binding=fit_nutrition_binding29($user,$grant);
    $row=fit_nutrition_row29($db,$owner,$day);
    $current=hash_equals($binding,$row['binding']??'')?($row['delivery']??'off'):'off';
    $revision=(int)($row['revision']??0);
    if ($op==='status') fit_ok(['state'=>'ready','delivery'=>$current,'revision'=>$revision]);
    if ($op==='retry') {
        if (!in_array($current,['remove','queued'],true)) fit_fail(409,'Reopen sharing to check the current day.');
        $ok=fit_nutrition_flush29($db,$owner,$day);
        fit_ok(['state'=>$ok?($current==='remove'?'removed':'sent'):'pending']);
    }
    if ($op!=='preview' && ($data['confirm']??false)!==true) fit_fail(422,'Confirm this day first.');
    $mysql=fit_mysql();
    if ($mysql) $db->beginTransaction();
    else $db->exec('BEGIN IMMEDIATE');
    $finish=static function(bool $commit)use($db,$mysql):void {
        if (!$mysql) $db->exec($commit?'COMMIT':'ROLLBACK');
        elseif ($commit) $db->commit();
        elseif ($db->inTransaction()) $db->rollBack();
    };
    try {
        if ($mysql) fit_row('SELECT id FROM fit_users WHERE id=? FOR UPDATE',[$owner]);
        $live=fit_current();
        if (!$live || !hash_equals($binding,fit_nutrition_binding29($live,$grant))
            || $row!==fit_nutrition_row29($db,$owner,$day)) throw new DomainException('The account or report changed. Reopen sharing.');
        if ($op==='remove') {
            if (!in_array($current,['sent','queued'],true)||($data['revision']??null)!==$revision)
                throw new DomainException('Reopen sharing to verify this date.');
            $db->prepare("UPDATE fit_nutrition29 SET delivery='remove',revision=revision+1 WHERE owner=? AND meal_day=?")
                ->execute([$owner,$day]);
        } else {
            $summary=fit_nutrition_summary29($db,$owner,$day,$zone,$revision+1);
            if (!$summary['meals']) throw new DomainException('Save a meal on this date before sharing.');
            $preview=hash_hmac('sha256',json_encode(['nutrition-preview29',$binding,$user['version'],$summary],JSON_THROW_ON_ERROR),$secret);
            if ($op==='send') {
                if (!is_string($data['preview']??null)||!hash_equals($preview,$data['preview']))
                    throw new DomainException('This day or permission changed. Preview it again.');
                $db->prepare('DELETE FROM fit_nutrition29 WHERE owner=? AND meal_day=?')->execute([$owner,$day]);
                $db->prepare("INSERT INTO fit_nutrition29(owner,meal_day,binding,zone_name,revision,delivery) VALUES(?,?,?,?,?,'queued')")
                    ->execute([$owner,$day,$binding,$zone,$revision+1]);
            }
        }
        $finish(true);
    } catch (Throwable $e) {
        $finish(false);
        if ($e instanceof DomainException) fit_fail(409,$e->getMessage());
        throw $e;
    }
    if ($op==='preview') fit_ok(['state'=>'preview','summary'=>$summary,'preview'=>$preview]);
    $ok=fit_nutrition_flush29($db,$owner,$day);
    fit_ok(['state'=>$ok?($op==='remove'?'removed':'sent'):'pending']);
}

// Local unlink must stay available during an outage. Retire local delivery
// first. A failed Cloud receipt returns an actionable warning to the member.
function fit_nutrition_detach29(PDO $db,array $user):bool
{
    try {
        require_once __DIR__.'/fitness-reports.php';
        fit_nutrition_prepare29($db);
        $db->prepare("UPDATE fit_nutrition29 SET delivery='off',revision=revision+1 WHERE owner=?")
            ->execute([$user['id']]);
        $id=filter_var($user['vp3_id'],FILTER_VALIDATE_INT);
        if (!$id || $id<1 || !($client=fit_vp3_client())) return false;
        $secret=$client['client_secret'];
        $request=static fn($url,$form)=>fit_vp3_request($url,$form,null,2);
        $check=fit_report_remote($secret,$id,'nutrition-check',[],$request);
        if (in_array($check['state']??'',['disconnected','consent'],true) && empty($check['revision'])) return true;
        $revision=$check['revision']??null;
        if (!is_string($revision)||!preg_match('/^[a-f0-9]{32}$/D',$revision)) return false;
        return (fit_report_remote($secret,$id,'nutrition-detach',compact('revision'),$request)['state']??'')==='removed';
    } catch (Throwable $e) {return false;}
}
