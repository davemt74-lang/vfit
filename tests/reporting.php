<?php
declare(strict_types=1);
// php tests/reporting.php [fitness-root] [cloud-root]. No external calls.
if (PHP_SAPI!=='cli') exit(1);
define('FITNESS_API',true);
$site=$argv[1]??'dist/site'; $cloud=($argv[2]??(getenv('VP3_CLOUD_ROOT') ?: dirname(__DIR__,2).'/cloud')).'/includes';
$h=sys_get_temp_dir().'/vfit-reports-'.bin2hex(random_bytes(6));
mkdir("$h/www",0700,true); $_SERVER['DOCUMENT_ROOT']=realpath("$h/www");
putenv('FITNESS_DATA_DIR='.realpath($h).'/private');
register_shutdown_function(function()use($h){
    foreach(['www','private'] as $d)if(is_dir("$h/$d")){
        foreach(new FilesystemIterator("$h/$d") as $f) unlink($f->getPathname());
        rmdir("$h/$d");
    }
    rmdir($h);
});
$dir="$h/www";
foreach(array_merge(glob("$site/fitness-report*.php"),glob("$cloud/fitness-report*.php"),["$cloud/fitness-connection-v2.php"]) as $f)
    copy($f,$dir.'/'.basename($f));
foreach(['fitness-storage','schema-metadata','connected-sites-v100','agent-specialist-management-v1','knowledge-retrieval-v162'] as $f)
    file_put_contents("$dir/$f.php","<?php\n");
function check23($ok,string $why):void{if(!$ok)throw new RuntimeException($why);}
function adapt23($file,$from,$to,$fixture=''):void{
    global $site,$dir;
    $s=file_get_contents("$site/$file.php");
    $a=strpos($s,"function $from(");$b=strpos($s,"function $to(");
    check23($a!==false&&$b>$a,$file);
    file_put_contents("$dir/$file.php",substr($s,0,$a).$fixture.substr($s,$b));
}
// Replace only HTTP response termination and outbound transport in temporary copies.
adapt23('fitness-auth','fit_fail','fit_text');
adapt23('fitness-vp3','fit_vp3_request','fit_vp3_identify');
class Response23 extends Exception {function __construct(public int $status,public array $body){}}
function fit_ok(array $data=[]):never{throw new Response23(200,$data);}
function fit_fail(int $status,string $message):never{throw new Response23($status,['error'=>$message]);}
function fit_db():PDO{return $GLOBALS['fitness'];}
function fit_mysql():bool{return false;}
function fit_backend():string{return 'new';}
function schema_metadata_table_exists(PDO $pdo,string $name):bool{
    $q=$pdo->prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?");
    $q->execute([$name]);return (bool)$q->fetchColumn();
}
function vp3_specialist_management_access_v1(PDO $db,array $u,string $key,bool $lock):array{
    return ['ready'=>true,'allowed'=>$key==='fitness'&&$u['allowed']==1];
}
function knowledge_retrieval_v162_owner_session($u,$p):bool{return $u['id']===$p;}
function vp3_evidence_rows_v5($db,$sql,$args,$offset):array{
    $q=$db->prepare($sql);$q->execute($args);return [$q->fetchAll(PDO::FETCH_ASSOC),null];
}
function vp3_connected_observation_v5($type,$kind,$key,$records,$src,$action,$facts):array{return [$key[1]=>$facts];}
function vp3_evidence_page_result_v5($reports,...$rest):array{return array_values($reports);}
function fit_vp3_request(string $url,array $form):array{
    global $vp,$secret,$wire;
    check23($url==='/api/fitness-report-v1.php','wrong endpoint');
    $wire[]=json_decode($form['body'],true,16,JSON_THROW_ON_ERROR);
    return vp3_fit_receive_v1($vp,$secret,$form['body'],$form['signature']);
}
require "$dir/fitness-auth.php"; require "$site/fitness-journal.php";
require "$dir/fitness-reports.php"; require "$dir/fitness-reports-v1.php";
function api23(string $action,array $args=[],int $status=200):array{
    try{
        if($action==='journal-save')fitness_journal($action,$args+['account'=>'member']);
        fitness_reports('reports-'.$action,$args+['account'=>'member']);
    }catch(Response23 $r){
        check23($r->status===$status,"$action expected $status, got ".$r->status.' '.json_encode($r->body));
        return $r->body;
    }
}
$fitness=new PDO('sqlite::memory:');$vp=new PDO('sqlite::memory:');
$fitness->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE,PDO::FETCH_ASSOC);
$_SESSION=['uid'=>'member','version'=>1];$wire=[];$secret=bin2hex(random_bytes(32));
$fitness->exec("CREATE TABLE fit_vp3(singleton,shared,client,secret);
 CREATE TABLE fit_limits(k TEXT PRIMARY KEY,tries,expires);
 CREATE TABLE fit_users(id,disabled,version INTEGER,vp3_id,name,email,mode,admin,password_hash);
 INSERT INTO fit_users VALUES('member',0,1,7,'Test','','workout',0,NULL),('second',0,1,8,'Test','','workout',0,NULL)");
$fitness->prepare("INSERT INTO fit_vp3 VALUES(1,0,'fitness',?)")->execute([fit_seal($secret)]);
$vp->exec("CREATE TABLE users(id INTEGER PRIMARY KEY,is_active,allowed); INSERT INTO users VALUES(7,1,1),(8,1,1);
 CREATE TABLE user_connected_sites(id,user_id INTEGER,app_key,client_id,status,metadata_json);
 INSERT INTO user_connected_sites VALUES(1,7,'fitness','fitness','active',NULL),(2,8,'fitness','fitness','active',NULL)");
$u=['id'=>7,'is_active'=>1,'allowed'=>1];vp3_fit_install_v1($vp);
$now=time();$zeros=array_fill(0,24,0);
$r=['id'=>'wk1','workspace'=>'workout','kind'=>1,'start'=>($now-90)*1000,'total'=>60,'snapshot'=>false,
 'plan'=>'private-plan','goals'=>[],'moves'=>[['Dumbbell curl',45],['private-exercise',15]],
 'active'=>array_replace($zeros,[18=>22,19=>21]),'sustained'=>$zeros,'longest'=>$zeros,
 'auto18'=>[[2,'Dumbbell curl','both',25,2,100,55,null,'manual'],[4,'Dumbbell curl','both',25,2,102,57,null,'manual']],
 'strength19'=>['reps'=>array_fill(0,2,[10,15,28,32,null,null,0,1,1]),'sets21'=>[[1,2000,99,101],[0,2000,101,103]]]];
// A new journal may carry private step and measurement provenance. Both
// receiver versions must see only the projection covered by the approval.
$r28=$r;
$r28['station28']=['free','free'];
$r28['guide28']=['version'=>1,'steps'=>[['move'=>'private-28','station'=>'free','target'=>30,'seconds'=>10,'state'=>'skipped','reason'=>'adaptive']]];
check23(fit_report_payload($r28,'qa',true)===fit_report_payload($r,'qa',true),'no guide or station leakage');
$r28['excluded28']=true;
try{fit_report_payload($r28,'qa',true);throw new RuntimeException('excluded report');}catch(InvalidArgumentException){}
unset($r28['excluded28']);
$r28['strength19']['sets21'][1][1]=0;
check23(fit_strength_report23($r28)['sets'][0][2]===null,'low coverage');
$r28['strength19']['sets21'][1][1]=2000;
foreach([0,1] as $i){
    $r28['auto18'][$i][3]=0;
    $r28['strength19']['reps'][$i]=[0,0,null,null,null,null,0,3,3];
}
check23(fit_strength_report23($r28)['sets'][0][2]===0,'explicit unweighted');
$r28['strength19']['reps'][0][7]=0;
check23(fit_strength_report23($r28)['sets'][0][2]===null,'unknown is never assumed zero');
$r28['station28'][1]='chair';
check23(count(fit_strength_report23($r28)['sets'])===2,'split at station change');
echo "PASS R28 known, unknown, station, exclusion, coverage and private guide projection\n";
$sel=['id'=>$r['id'],'start'=>$r['start']];$detail=['detail'=>true];
$save=fn($v,$rows)=>api23('journal-save',['key'=>'vp3.fitness.r4.sessions','version'=>$v,'rows'=>$rows]);
$save(0,[$r]);
check23(api23('status')['state']==='consent','no grants initially');
$vp->prepare('INSERT INTO vp3_fit_consent_v1 VALUES (?,?)')->execute([7,bin2hex(random_bytes(24))]);
$basic=api23('status');
check23($basic['state']==='ready'&&!($basic['detailed']??false),'legacy grant stays basic');
$before=count($wire);api23('preview',['account'=>'second']+$sel,409);check23(count($wire)===$before,'cross-account call');
$send=fn($v)=>['preview'=>$v['preview'],'confirm'=>true];
$v=api23('preview',$sel);
check23($v['state']==='preview'&&is_string($v['preview'])&&!isset($v['summary']['details']),'basic preview');
check23(api23('send',$sel+$send($v))['state']==='sent','basic delivery');
api23('preview',$detail+$sel,409);api23('enable',$detail+['confirm'=>true],409);
echo "PASS encrypted journal, legacy basic grant, wrong account, basic send, detailed permission gate\n";
if (($argv[3]??'')==='basic-only') exit(0);
vp3_fit_choice_v1($vp,$u,'allow-detail');
$state=api23('status');check23($state['canDetail']&&$state['detailed']&&!$state['automatic'],'scoped grant');
$v=api23('preview',$sel+$detail);$d=$v['summary']['details'];
check23($d['totalSets']===1&&$d['totalReps']===2&&$d['totalVolume']==50&&$d['effort']>0,'totals');
check23(array_slice($d['sets'][0],0,7)==['Dumbbell curl',4,10,15,2,4,101]&&array_slice($d['sets'][0],8)==[100,102],'set');
check23(count($d['muscles'])===24&&$d['muscles'][18]==22,'muscles');
api23('send',$sel+$detail+['preview'=>$v['preview']],422);
$r['active'][18]=23;$save(1,[$r]);
api23('send',$sel+$detail+$send($v),409);
$v=api23('preview',$sel+$detail);
check23(api23('send',$sel+$detail+$send($v))['state']==='sent','manual send');
$stored=$vp->query("SELECT summary FROM vp3_fit_reports_v1 WHERE owner_id=7")->fetchAll(PDO::FETCH_COLUMN);
$received=json_decode($stored[0],true);
check23(isset($received['ref'])&&!isset($v['summary']['ref']),'private reference stays off the preview');
unset($received['ref']);check23(count($stored)===1&&$received==$v['summary'],'idempotent, exact preview');
check23(!preg_match('/private-|auto18|strength19|sets21|landmarks/',json_encode($wire)),'private fields leaked');
echo "PASS preview matches recipient, stale preview and missing confirmation refused, same session updated once\n";
$sample=end($wire)['summary'];
$direct=fn($id,$s)=>fit_report_remote($secret,$id,'send',['summary'=>$s,'approval'=>vp3_fit_wire_key23(vp3_fit_approval_v1($vp,$id))]);
foreach([['photo'=>'x'],['details'=>['notes'=>'x']],['moves'=>[['custom']]],['details'=>['muscles'=>[61]]],
    ['details'=>['totalReps'=>3]],['details'=>['totalVolume'=>-1]],['details'=>['effort'=>0]],
    ...array_map(fn($bad)=>['details'=>['sets'=>[$bad]]],[[0=>'custom'],[1=>8],[2=>501],[4=>0],[8=>181],[10=>'x']])] as $i=>$patch){
    try{$direct(7,array_replace_recursive($sample,$patch));throw new RuntimeException("accepted invalid field $i");}
    catch(InvalidArgumentException $e){check23($e->getMessage()==='Invalid summary','unexpected rejection');}
}
check23($vp->query("SELECT summary FROM vp3_fit_reports_v1")->fetchColumn()===$stored[0],'invalid payload altered stored report');
echo "PASS rejected 13 invalid reports, original report intact\n";
api23('enable',$detail,422);
check23(api23('enable',$detail+['confirm'=>true])['automatic'],'automate');
check23(api23('status')['automaticDetail'],'automatic detail persisted');
api23('auto',$sel);check23(end($wire)['op']!=='send','no historical auto upload');
$new=['id'=>'wk2','start'=>(time()+3)*1000];
$video=['id'=>'video','start'=>$r['start']];
$save(2,[$r,$new+$r,$video+['kind'=>2]+$r]);
api23('preview',$video,422);
check23(api23('auto',$new)['state']==='sent'&&isset(end($wire)['summary']['details']),'future automatic detail');
check23(vp3_fit_progress_v1($vp,$u)['detailed_weeks'][0]['reps']===4,'specialist trend');
$obs=fn()=>vp3_fitness_page_v1($vp,['user'=>$u,'principal'=>7],0);
$facts=$obs()[0]['strength'];$brief=fn($u)=>implode(' ',vp3_fit_brief_v1($vp,$u));
check23($facts['detected_reps']===2&&$facts['recent_sets'][0]['assigned_lb_right']===15&&$facts['estimates_only'],'detailed evidence');
check23($facts['estimated_muscle_seconds']['Biceps']===['left'=>23,'right'=>21]&&str_contains($brief($u),'Biceps'),'muscle brief');
check23(!str_contains($brief($u),'Same assigned load'),'insufficient reps');
check23(vp3_fitness_page_v1($vp,['user'=>$u,'principal'=>8],0)[0]==='unavailable','wrong principal');
vp3_fit_choice_v1($vp,['id'=>8]+$u,'allow-detail');
check23(!vp3_fit_progress_v1($vp,['id'=>8]+$u),'other owner has no progress');
$_SESSION['uid']='second';api23('preview',['account'=>'second']+$sel+$detail,409);$_SESSION['uid']='member';
$second=['id'=>8]+$u;
// A matching set 30 workouts back is eligible. At 31 back it is outside the comparison.
for($i=0;$i<=32;$i++){
    $test=$sample;$test['ref']=hash('sha256',"second-$i");$test['started']=$now-90+$i;
    $d=&$test['details'];$d['totalReps']=$d['sets'][0][4]=3;
    $d['sets'][0][2]=$i>0&&$i<30?12:10;$d['totalVolume']=3*($d['sets'][0][2]+15);
    $d['sets'][0][5]=$i===0?9:6;unset($d);
    check23($direct(8,$test)['state']==='sent','comparison fixture');
    if($i===30){
        check23(str_contains($brief($second),'2 s versus 3 s'),'match exactly 30 back');
        foreach([[0=>'Lateral raise'],[1=>1],[2=>null],[2=>8],[3=>null]] as $change){
            $other=array_replace_recursive($test,['details'=>['sets'=>[$change]]]);
            check23(!str_contains(implode(' ',vp3_fit_compare23($vp,$second,$other)),'Same assigned load'),'unmatched set');
        }
        $test['details']['sets'][0][2]=12;$test['details']['totalVolume']=81;$direct(8,$test);
    }
    if($i===31)check23(!str_contains($brief($second),'Same assigned load'),'exclude report 31 back');
    if($i===32)check23(str_contains($brief($second),'2 s versus 2 s'),'recent matching sets');
}
vp3_fit_choice_v1($vp,$second,'clear');
echo "PASS scoped evidence, brief, comparable sets and 30-report window\n";
check23(api23('pause')['state']==='paused'&&api23('auto',$new)['state']==='paused','local pause');
api23('enable',['confirm'=>true]);
check23(api23('auto',$new+$detail)['state']==='sent'&&!isset(end($wire)['summary']['details']),'cannot upgrade auto with a request flag');
vp3_fit_choice_v1($vp,$u,'allow');
check23($direct(7,$sample)['state']==='consent','direct detail denied under basic grant');
$basicOnly=vp3_fit_progress_v1($vp,$u);
check23($basicOnly['last_7_days_reports']===2&&!isset($basicOnly['detailed_weeks'])&&!str_contains(json_encode($basicOnly),'Dumbbell curl'),'downgrade masks old details');
check23(!isset($obs()[1]['strength'])&&!str_contains(json_encode([$obs(),vp3_fit_brief_v1($vp,$u)]),'Dumbbell curl'),'downgrade masks evidence');
check23(!api23('status')['automatic'],'grant rotation pauses existing automation');
vp3_fit_choice_v1($vp,$u,'allow-detail');
api23('enable',$detail+['confirm'=>true]);vp3_fit_choice_v1($vp,$u,'pause');
check23(api23('status')['state']==='consent'&&api23('auto',$new)['state']==='paused','revoke');
check23(!vp3_fit_brief_v1($vp,$u),'revocation hides insights');
vp3_fit_choice_v1($vp,$u,'clear');check23(!$vp->query('SELECT COUNT(*) FROM vp3_fit_reports_v1')->fetchColumn(),'clear');
echo "PASS future-only automation, scoped trends, downgrade, pause, revoke, report erasure\n";

// Preserve R29 pairings. R30-only cases run against an upgraded sender.
if(!function_exists('fit_report_refs30'))exit(0);
$fitness->exec('DELETE FROM fit_limits');
vp3_fit_choice_v1($vp,$u,'allow-detail');
$pair=['partner30'=>true,'reps30'=>4]+$r;
$save(3,[$pair]);
$personal=api23('preview',$sel+$detail);
check23($personal['personalOnly']&&!isset($personal['summary']['details']),'paired detail suppressed');
check23(api23('send',$sel+$detail+$send($personal))['state']==='sent','personal summary delivered');
$original=end($wire);
check23(!preg_match('/partner30|reps30|details|private-|wk1|guide28|landmarks|station28/',json_encode($original)),'partner data leaked');
$corrected=['start'=>$r['start']-600000,'originalStart30'=>$r['start']]+$pair;
$save(4,[$corrected]);
$after=['start'=>$corrected['start']]+$sel;
if(empty($personal['workoutRevisions'])){
    check23($original['op']==='send','legacy operation');
    api23('preview',$after,409);
    api23('withdraw',$after+['confirm'=>true],409);
    echo "PASS R30 personal summary with legacy Cloud, corrections and withdrawals fail closed\n";
    exit(0);
}
$save(5,[$corrected]);
$preview=api23('preview',$after);
check23(api23('send',$after+$send($preview))['state']==='sent','correction delivered');
$changed=end($wire);
check23($original['summary']['ref']===$changed['summary']['ref']&&$changed['revision']>$original['revision'],'stable ID, increasing revision');
check23(api23('send',$after+$send($preview))['state']==='sent','exact retry acknowledged');
$replay=static function(array $req)use($secret):string{
    return fit_report_remote($secret,$req['uid'],$req['op'],$req)['state'];
};
check23($replay($original)==='stale','old request rejected');
$rows=$vp->query('SELECT started FROM vp3_fit_reports_v1 WHERE owner_id=7')->fetchAll(PDO::FETCH_COLUMN);
check23(count($rows)===1&&$rows[0]===intdiv($after['start'],1000),'one corrected workout');
api23('withdraw',$after,422);
$save(6,[['excluded28'=>true]+$corrected]);
api23('preview',$after,409);
check23(api23('withdraw',$after+['confirm'=>true])['state']==='removed','withdraw excluded workout');
$removed=end($wire);
check23(!isset($removed['summary'])&&$replay($removed)==='removed','idempotent removal without workout content');
check23($replay($changed)==='stale'&&!vp3_fit_progress_v1($vp,$u)&&!vp3_fit_brief_v1($vp,$u),'withdrawal wins');
$save(7,[$corrected]);
api23('send',$after+$send($preview),409);
vp3_fit_choice_v1($vp,$u,'pause');vp3_fit_choice_v1($vp,$u,'allow-detail');
check23($replay($changed)==='consent'&&!vp3_fit_brief_v1($vp,$u),'reconnect rejects old authority');
$preview=api23('preview',$after);
check23(api23('send',$after+$send($preview))['state']==='sent','explicit new consent and fresh preview can re-share');
foreach([['reps30'=>-1],['partner30'=>'name'],['partnerId'=>'person']] as $bad)
    api23('journal-save',['key'=>'vp3.fitness.r4.sessions','version'=>8,'rows'=>[$bad+$pair]],422);
echo "PASS R30 owner-only summary, date correction, idempotence, exclusion, withdrawal, stale replay and reapproval\n";
