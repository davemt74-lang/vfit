<?php
declare(strict_types=1);
if (!defined('FITNESS_API')) { http_response_code(404); exit; }
require_once __DIR__.'/fitness-vp3.php';

function fit_report_moves23(bool $detail):array {
    $base=['Bicycle','Double tuck','Side shift','Bent-knee hold','Rock back','Wide recline','Single knee lift',
        'Long reach','High bicycle','Rolling tuck','Foot lift','Seated curl','Knee lift','Leg extension','Seated hold','Unclassified'];
    return $detail?array_merge($base,['Dumbbell curl','Arm curl','Lateral raise','Shoulder press','Seated lateral raise',
        'Seated shoulder press','Knee drive','Side bend','Hip hinge','Squat','Lunge','Push-up','Standing','Walking',
        'Downward dog','Forward fold','Side plank','Plank','Tree pose','Warrior II','Single-leg balance','Overhead stretch',
        'Reach','Movement','Seated','Freestanding','Arm sweep','Side reach']):$base;
}

// Match the studio's observed rep score, including its neutral value when wrist speed is unknown.
function fit_rep_points23(array $r,?array $hand):float {
    $rates=array_filter([$hand[2]??null,$hand[3]??null],static fn($v)=>is_numeric($v)&&$v>0);
    $pace=$rates?min(1.25,max(.85,1+(array_sum($rates)/count($rates)-35)/260)):1;
    $lb=min(120,$r[3]/($r[2]==='both'?2:1));
    return $r[4]*($r[6]/100)*(1+log1p($lb/12)*.6)*(.55+.45*min(1.6,$r[5]/90))*$pace;
}
function fit_set_tuple23(array $s):array {
    // Unqualified sets still contribute to observed totals. Null loads
    // keep them out of matched-set claims on either Cloud version.
    if ($s['uncertain']||$s['pattern']>4||$s['observed']<.8*$s['seconds']||
        $s['observed']>$s['seconds']+.002*$s['n']||$s['arc']<12*$s['n'])$s['lb']=[null,null];
    return [$s['name'],$s['pattern'],$s['lb'][0],$s['lb'][1],$s['n'],round($s['seconds'],2),
        round($s['arc']/$s['n'],1),round($s['effort'],1),
        $s['counts'][0]?round($s['side'][0]/$s['counts'][0],1):null,
        $s['counts'][1]?round($s['side'][1]/$s['counts'][1],1):null];
}
// Derive summaries from validated, account-owned journal rows. Keep raw rep timing,
// camera data, notes, plan names, calibration, wrist traces and personal labels local.
function fit_strength_report23(array $r):array {
    $sets=[];$s=null;$n=0;$volume=0;$effort=0;
    $labels=fit_report_moves23(true);
    foreach(($r['auto18']??[]) as $i=>$rep){
        [$end,$name,$side,$load,$duration,$arc]=$rep;
        if (!in_array($name,$labels,true))throw new InvalidArgumentException();
        $hand=$r['strength19']['reps'][$i]??null;
        $d=$r['strength19']['sets21'][$i]??null;
        $arm=(bool)preg_match('/curl|press|raise/i',$name);
        $station=$r['station28'][$i]??null;
        $first=!$s||$station!==$s['station']||!empty($d[0])||$name!==$s['name']||$end-$duration-$s['end']>=15||$end<$s['end']-.65;
        $lb=[];
        foreach (['left','right'] as $k=>$which){
            // Missing, lost or ambiguous is different from a deliberate
            // unweighted selection (origin 3). Never publish an invented zero.
            $working=!$arm||$side==='both'||$side===$which;
            $lb[$k]=$working&&($hand[7+$k]??0)>0?$hand[$k]:null;
            if ($s&&$lb[$k]!==null&&$s['lb'][$k]!==null&&abs($lb[$k]-$s['lb'][$k])>.051)$first=true;
        }
        if($first){
            if($s)$sets[]=fit_set_tuple23($s);
            $s=['name'=>$name,'station'=>$station,'uncertain'=>false,'observed'=>0,'lb'=>[null,null],'pattern'=>0,'n'=>0,'arc'=>0,'seconds'=>0,'effort'=>0,
                'side'=>[0,0],'counts'=>[0,0],'end'=>$end-$duration];
        }
        foreach (['left','right'] as $k=>$which)
            if((!$arm||$side==='both'||$side===$which)&&$lb[$k]===null)$s['uncertain']=true;
        if($station==='unknown'||!$d)$s['uncertain']=true;
        $s['observed']+=($d[1]??0)/1000;
        $points=fit_rep_points23($rep,$hand);
        $s['pattern']|=match($side){'both'=>4,'left'=>1,'right'=>2};
        $s['seconds']+=max(0,$end-max($s['end'],$end-$duration));
        $s['end']=max($end,$s['end']);$s['n']++;$s['arc']+=$arc;$s['effort']+=$points;
        foreach(['left','right'] as $k=>$which){
            if($lb[$k]!==null)$s['lb'][$k]=$lb[$k];
            if($side!=='both'&&$side!==$which)continue;
            $a=$d[2+$k]??($side!=='both'?$arc:null);
            if($a!==null){$s['side'][$k]+=$a;$s['counts'][$k]++;}
        }
        $n++;$volume+=$load;$effort+=$points;
    }
    if($s)$sets[]=fit_set_tuple23($s);
    $muscles=[];
    for($k=0;$k<24;$k++)$muscles[]=round(min($r['total'],$r['active'][$k]??0),1);
    return ['sets'=>array_slice($sets,-48),'totalSets'=>count($sets),'totalReps'=>$n,
            'totalVolume'=>round($volume,1),'effort'=>round($effort,1),'muscles'=>$muscles];
}
function fit_report_payload(array $r,string $owner,bool $detail=false,bool $versioned=true):array {
    if (($r['kind']??0)!==1||($r['workspace']??'')!=='workout'||!empty($r['snapshot'])||!empty($r['excluded28'])||
        ($r['total']??0)<1||$r['total']>86400||empty($r['moves']))throw new InvalidArgumentException();
    // A paired workout is a member's personal summary, even under a solo
    // detail grant. No other participant, raw interaction or room is shared.
    if(!empty($r['partner30']))$detail=false;
    $names=fit_report_moves23($detail);
    $values=array_column($r['energy']??[],1,0);
    $rows=[];
    foreach ($r['moves'] as $i=>[$label,$time]) {
        $n=in_array($label,$names,true)?$label:'Other';
        $rows[$n]??=[$n,0,null];$rows[$n][1]+=$time;
        if(isset($values[$i]))$rows[$n][2]=($rows[$n][2]??0)+$values[$i];
    }
    $summary=[];
    foreach($rows as [$n,$t,$k])$summary[]=[$n,(int)round($t),$k===null?null:(int)round($k)];
    $out=['ref'=>fit_report_refs30($r,$owner)[$versioned?'ref':'legacyRef'],'started'=>intdiv($r['start'],1000),
        'seconds'=>(int)round($r['total']),'moves'=>$summary];
    if($detail)$out['details']=fit_strength_report23($r);
    return $out;
}
function fit_report_remote(string $secret,int $id,string $op,array $data=[],?callable $request=null):array {
    $request??='fit_vp3_request';
    $body=json_encode(['uid'=>$id,'ts'=>time(),'op'=>$op]+$data,JSON_THROW_ON_ERROR);
    return $request('/api/fitness-report-v1.php',['body'=>$body,
        'signature'=>hash_hmac('sha256',"VP3-Fitness/13\n".$body,$secret)]);
}
// A journal ID is stable across date corrections. The time-based R23 alias
// lets an upgraded Cloud retire the old row without learning the journal ID.
function fit_report_refs30(array $r,string $owner):array {
    $scope=$owner."\0".$r['id'];
    return ['ref'=>hash('sha256',"workout30\0".$scope),
        'legacyRef'=>hash('sha256',$scope."\0".($r['originalStart30']??$r['start']))];
}

function fit_report_revision30(string $secret,int $id,string $key,string $ref):int {
    try{$head=fit_report_remote($secret,$id,'workout-head',['approval'=>$key,'ref'=>$ref]);}
    catch(Throwable){fit_fail(502,'Could not check the last shared version. Try again.');}
    if(($head['state']??'')!=='ready'||!is_int($head['revision']??null)||$head['revision']<0||$head['revision']>=9007199254740991)
        fit_fail(409,'Check your workout sharing permissions in VP3 Cloud.');
    return $head['revision']+1;
}
function fitness_reports(string $action,array $data):never {
    $user=fit_current();
    if (!$user||($data['account']??null)!==$user['id'])fit_fail(409,'Reload this account before sharing.');
    $owner=$user['id'];$db=fit_db();
    if (str_starts_with($action,'reports-nutrition-')) {
        require_once __DIR__.'/fitness-body.php';
        require_once __DIR__.'/fitness-food.php';
        require_once __DIR__.'/fitness-nutrition29.php';
        fit_nutrition_request29($db,$user,$action,$data);
    }
    if (!fit_mysql()) $db->exec('CREATE TABLE IF NOT EXISTS fit_report_optin(owner TEXT PRIMARY KEY,binding TEXT NOT NULL,approval TEXT NOT NULL,started INTEGER NOT NULL)');
    $off=static function()use($db,$owner){$db->prepare('DELETE FROM fit_report_optin WHERE owner=?')->execute([$owner]);};
    if ($action==='reports-pause'){$off();fit_ok(['state'=>'paused','automatic'=>false]);}
    if(!in_array($action,['reports-status','reports-preview','reports-enable','reports-send','reports-auto','reports-withdraw'],true))fit_fail(404,'Unknown reporting action.');
    $pref=fit_row('SELECT * FROM fit_report_optin WHERE owner=?',[$owner]);
    $binding=hash('sha256',$owner.'|'.$user['vp3_id'].'|'.$user['version']);
    if ($pref&&!hash_equals($pref['binding'],$binding)){$off();$pref=null;}
    if ($action==='reports-auto'&&!$pref)fit_ok(['state'=>'paused','automatic'=>false]);
    $id=filter_var($user['vp3_id'],FILTER_VALIDATE_INT);
    if (!$id||$id<1||!($client=fit_vp3_client()))fit_fail(409,'Attach an active VP3 account in My account.');
    fit_rate_limit('report',30,60,$owner);
    $secret=$client['client_secret'];
    try{$out=fit_report_remote($secret,$id,'check');}
    catch(Throwable){fit_fail(502,'Fitness Specialist unavailable. Check your VP3 Cloud connection and try again.');}
    $state=$out['state']??'';
    if ($state!=='ready'||!is_string($out['approval']??null)||strlen($out['approval'])!==48){
        $off();
        fit_ok(['state'=>in_array($state,['locked','disconnected','consent'],true)?$state:'unavailable','automatic'=>false]);
    }
    $key=$out['approval'];
    $cap=($out['canDetail']??false)===true;
    $permitted=$cap&&($out['detailed']??false)===true;
    // Preserve the R22 summary fingerprint. Automatic details require their own
    // explicit choice, even when VP3 has authorized receipt of detailed reports.
    $basic=hash('sha256',$key);$extended=hash('sha256',"fitness-detail-23|".$key);
    $autoDetail=$pref&&$permitted&&hash_equals($pref['approval'],$extended);
    if ($pref&&!$autoDetail&&!hash_equals($pref['approval'],$basic)){$off();$pref=null;}
    $versioned=($out['workoutRevisions']??false)===true;
    $status=['workoutRevisions'=>$versioned,'automatic'=>(bool)$pref,'canDetail'=>$cap,'detailed'=>$permitted,'automaticDetail'=>$autoDetail];
    if ($action==='reports-status')fit_ok(['state'=>'ready']+$status);
    if ($action==='reports-auto'&&!$pref)fit_ok(['state'=>'paused','automatic'=>false]);
    $withdraw=$action==='reports-withdraw';
    if($withdraw&&!$versioned)fit_fail(409,'Update VP3 Cloud to withdraw one workout. You can still clear all reports in VP3.');
    if (in_array($action,['reports-enable','reports-send','reports-withdraw'],true)&&($data['confirm']??false)!==true)fit_fail(422,'Confirm sharing first.');
    $detail=!$withdraw&&($action==='reports-auto'?$autoDetail:(($data['detail']??false)===true));
    if ($detail&&!$permitted)fit_fail(409,'Open Reports & consent for the Fitness Specialist in VP3 Cloud and allow detailed reports.');
    if ($action==='reports-enable'){
        $db->prepare('REPLACE INTO fit_report_optin(owner,binding,approval,started) VALUES(?,?,?,?)')
           ->execute([$owner,$binding,$detail?$extended:$basic,time()]);
        fit_ok(['state'=>'ready','automatic'=>true,'automaticDetail'=>$detail]+$status);
    }
    $q=$db->prepare("SELECT content FROM fitness_journal WHERE owner=? AND collection IN ('vp3.fitness.r4.sessions','vp3.fitness.chair.r5.sessions')");
    $q->execute([$owner]);
    $selected=null;
    foreach ($q->fetchAll(PDO::FETCH_COLUMN) as $encoded) {
        foreach(json_decode(fit_open($encoded),true,64,JSON_THROW_ON_ERROR) as $r){
            if ($r['id']!==($data['id']??null))continue;
            if(!$withdraw&&!empty($r['excluded28']))fit_fail(409,'Excluded workouts cannot be shared.');
            if($r['start']!==($data['start']??null)||(!$withdraw&&$selected!==null&&$selected!=$r))
                fit_fail(409,'Resolve the conflicting workout copies before sharing.');
            $selected=$r;
        }
    }
    if($selected!==null){
        $r=$selected;
        $auto=$action==='reports-auto';
        $paired=!empty($r['partner30']);
        if($withdraw){
            if($r['kind']!==1||$r['workspace']!=='workout'||!empty($r['snapshot']))fit_fail(422,'Choose a completed workout.');
            $refs=fit_report_refs30($r,$owner);
            $rev=fit_report_revision30($secret,$id,$key,$refs['ref']);
            try{$sent=fit_report_remote($secret,$id,'workout-remove',$refs+['approval'=>$key,'revision'=>$rev]);}
            catch(Throwable){fit_fail(502,'Withdrawal unconfirmed. Retry from My account.');}
            if(($sent['state']??'')!=='removed')fit_fail(409,'The shared report or permission changed. Check VP3 and retry.');
            fit_ok(['state'=>'removed']+$status);
        }
        // Paired summaries always require a deliberate owner preview. Date
        // corrections are never future workouts, even if the date moved.
        if ($auto&&($paired||isset($r['originalStart30'])||$r['start']<$pref['started']*1000||
            !fit_row('SELECT 1 FROM fit_report_optin WHERE owner=? AND binding=? AND approval=? AND started=?',[$owner,$binding,$pref['approval'],$pref['started']])))
            fit_ok(['state'=>'paused','automatic'=>(bool)$pref]);
        if(!$versioned&&isset($r['originalStart30']))
            fit_fail(409,'Update VP3 Cloud before sharing a corrected time to avoid a duplicate workout.');
        try{$summary=fit_report_payload($r,$owner,$detail,$versioned);}
        catch(InvalidArgumentException){fit_fail(422,'Select a completed camera workout of at least one second.');}
        $extra=[];
        $prefix='';
        if($versioned){
            $refs=fit_report_refs30($r,$owner);
            if($action==='reports-send'){
                if(!is_string($data['preview']??null)||!preg_match('/^([1-9][0-9]{0,15})[.][a-f0-9]{64}$/D',$data['preview'],$match))
                    fit_fail(409,'Preview this workout again.');
                $rev=(int)$match[1];
            }else $rev=fit_report_revision30($secret,$id,$key,$summary['ref']);
            $extra=['legacyRef'=>$refs['legacyRef'],'revision'=>$rev,'automatic'=>$auto];
            $prefix=$rev.'.';
        }
        if(!$auto){
            $signed=['fitness-preview-23',$binding,$key,$summary];
            if($versioned)$signed[]=$extra;
            $preview=$prefix.hash_hmac('sha256',json_encode($signed,JSON_THROW_ON_ERROR),$secret);
            if($action==='reports-preview'){
                unset($summary['ref']);
                fit_ok(['state'=>'preview','summary'=>$summary,'preview'=>$preview,'personalOnly'=>$paired]+$status);
            }
            if(!is_string($data['preview']??null)||!hash_equals($preview,$data['preview']))
                fit_fail(409,'The workout or permission changed. Preview it again before sending.');
        }
        try{$sent=fit_report_remote($secret,$id,$versioned?'workout-send':'send',['summary'=>$summary,'approval'=>$key]+$extra);}
        catch(Throwable){fit_fail(502,'Delivery unconfirmed. Retry the workout in My account.');}
        if (($sent['state']??'')==='stale')fit_fail(409,'A newer change or withdrawal is on file. Preview the current workout in My account.');
        if (($sent['state']??'')!=='sent')fit_fail(409,'Check your Fitness Specialist access and consent.');
        fit_ok(['state'=>'sent']+$status);
    }
    fit_fail(409,'Sync this completed workout first, then retry.');
}
