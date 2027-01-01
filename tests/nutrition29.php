<?php
declare(strict_types=1);
// Reuse the paired isolated SQLite stores and real signed transport fixture.
if (PHP_SAPI!=='cli') exit(64);
require __DIR__.'/reporting.php';
foreach (['fitness-nutrition29','fitness-diary29','fitness-body','fitness-food'] as $name)
    copy("$site/$name.php","$dir/$name.php");
require_once "$dir/fitness-food.php";
require_once "$dir/fitness-report-nutrition-v29.php";
vp3_nutrition_install_v29($vp);
$day='2026-03-08';
$zone='America/Phoenix';
$args=compact('day','zone');
$entry=$args+['id'=>bin2hex(random_bytes(16)),'version'=>0,'time'=>'13:43','meal'=>'lunch','notes'=>'private-note',
    'title'=>'private-meal','ingredients'=>[['name'=>'private-dish','grams'=>150,'kcal'=>200,'protein'=>12],
        ['name'=>'private-sauce','grams'=>10,'kcal'=>50]]];
$food=static function(string $op,array $data) {
    try {fitness_food('food-'.$op,$data+['account'=>'member']);}
    catch(Response23 $r) {
        check23($r->status===200,"$op failed ".json_encode($r->body));
        return $r->body;
    }
};
$action=static fn($op,$data=[],$status=200)=>api23('nutrition-'.$op,$data+$args,$status);
$wire=[];
$food('save',$entry);
$food('water',['day'=>$day,'waterMl'=>350]);
check23(!$wire,'Private diary updates never contact Cloud');
check23($action('status')['state']==='consent','No nutrition grant');
$choice=static fn($op)=>vp3_nutrition_choice_v29($vp,$u,'nutrition-'.$op,vp3_nutrition_settings_v29($vp,7)['revision']??'');
check23($choice('allow') && $action('status')['delivery']==='off','Nutrition enabled without workout grant');
$preview=$action('preview');
check23($preview['summary']['totals']['kcal']['value']==305 && $preview['summary']['totals']['protein']['partial'] &&
    $preview['summary']['waterMl']===350,'Server composes a preview with portion math, hydration and partial coverage');
$entry['version']=1;
$entry['ingredients'][0]['grams']=100;
$food('save',$entry);
$action('send',['confirm'=>true,'preview'=>$preview['preview']],409);
$preview=$action('preview');
$action('send',['preview'=>$preview['preview']],422);
$action('send',['preview'=>$preview['preview'],'confirm'=>true,'zone'=>'UTC'],409);
$action('send',['account'=>'second','preview'=>$preview['preview'],'confirm'=>true],409);
$action('send',['preview'=>$preview['preview'],'confirm'=>true,'notes'=>'no'],422);
check23($action('send',['preview'=>$preview['preview'],'confirm'=>true])['state']==='sent','Confirmed nutrition arrives');
$delivered=end($wire);
check23($delivered['summary']==$preview['summary'] && $delivered['op']==='nutrition-send' &&
    !preg_match('/private-|13:43|ingredients|body|notes|photo/',json_encode($wire)),'Exact preview delivered without raw details');
$action('send',['preview'=>$preview['preview'],'confirm'=>true],409);
$days=static fn()=>vp3_nutrition_days_v29($vp,$u,vp3_nutrition_grant_v29($vp,7));
check23(count($days())===1 && $days()[0]['totals']['kcal']['value']===205,'One day shared');
$entry['version']=2;
$entry['ingredients'][0]['grams']=80;
$food('save',$entry);
check23(count($days())===1 && $days()[0]['totals']['kcal']['value']===165,'Later correction replaces the approved day');
$food('water',['day'=>$day,'waterMl'=>500]);
check23($days()[0]['waterMl']===500,'Hydration also corrects the same date');
$stored=$vp->query("SELECT approval FROM vp3_fit_nutrition_v29 WHERE owner_id=7")->fetchColumn();
$vp->exec("UPDATE users SET allowed=0 WHERE id=7");
$entry['version']=3;
$entry['ingredients'][0]['grams']=50;
$food('save',$entry);
check23(fit_nutrition_row29($fitness,'member',$day)['delivery']==='queued'&&end($wire)['op']==='nutrition-check','Unavailable Cloud defers without sending revised totals or rolling back the meal');
$vp->exec("UPDATE users SET allowed=1 WHERE id=7");
check23($action('retry')['state']==='sent' && $days()[0]['totals']['kcal']['value']===105,'Retry recomputes the current aggregate');
$entry['version']=4;
$entry['day']='2026-03-09';
$food('save',$entry);
check23(!$days() && end($wire)['op']==='nutrition-remove' && count(end($wire)['summary'])===2,'Moving the final meal retracts its old date and never grants the destination');
$entry['version']=5;
$entry['day']=$day;
$n=count($wire);
$food('save',$entry);
check23(!$days() && count($wire)===$n,'A re-created day does not inherit an old opt-in');
$preview=$action('preview');
$action('send',['preview'=>$preview['preview'],'confirm'=>true]);
$revision=$action('status')['revision'];
check23($action('remove',compact('revision')+['confirm'=>true])['state']==='removed'&&!$days(),'Explicit withdrawal preserves the local diary');
$preview=$action('preview');
$action('send',['preview'=>$preview['preview'],'confirm'=>true]);
$food('delete',['id'=>$entry['id'],'version'=>6]);
check23(!$days()&&end($wire)['op']==='nutrition-remove','Deleting the final meal withdraws even if water remains');
$choice('clear');
check23(!$vp->query('SELECT COUNT(*) FROM vp3_fit_days_v29')->fetchColumn(),'Cloud clear removes tombstones too');
echo "PASS R29 paired private diary, signed nutrition approval and preview, corrections, retry, withdrawal and deletion\n";
