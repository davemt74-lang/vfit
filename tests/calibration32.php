<?php
declare(strict_types=1);
define('FITNESS_API',true);
function fit_fail(int $status,string $message): never {
    throw new InvalidArgumentException($message,$status);
}
require ($argv[1]??'app').'/fitness-body.php';
function invalid(array $profile): void {
    try { body_profile($profile); }
    catch (InvalidArgumentException $e) { if ($e->getCode()===422) return; throw $e; }
    throw new RuntimeException('Unexpected acceptance of invalid calibration.');
}
$old=['v'=>1,'time'=>1670000000000,'quality'=>.88,'views'=>1,'frames'=>16,'standLean'=>2,'standKnee'=>5,'noise'=>.02];
if (body_calibration($old)!==$old) throw new RuntimeException('Lost v1 profile.');
invalid(['calibration'=>$old+['leftKnee'=>10]]);
$summary=['time'=>$old['time'],'frames'=>16,'quality'=>.88,'views'=>1,'source'=>'camera'];
$new=array_replace($old,['v'=>2,'leftKnee'=>0,'frames'=>32,'steps'=>['Stand'=>$summary+['height'=>178],'Left'=>$summary]]);
$profile=['height'=>178,'calibration'=>$new];
if (body_profile($profile)!==$profile) throw new RuntimeException('Lost v2 calibration data.');
foreach (['landmarks'=>[1,2,3],'source'=>'device-id','time'=>0,'quality'=>NAN,'frames'=>20,'height'=>178] as $k=>$v) {
    $bad=$profile;
    $bad['calibration']['steps']['Left'][$k]=$v;
    invalid($bad);
}
invalid(['height'=>190,'calibration'=>$new]);
invalid(['height'=>178,'calibration'=>$new+['rightKnee'=>14]]);
invalid(['height'=>178,'calibration'=>$new+['image'=>'data:image/jpeg']]);
echo "PASS R32 calibrated profile schema and old profile compatibility\n";
