<?php
declare(strict_types=1);
define('FITNESS_API',true);
require_once __DIR__.'/fitness-pwa.php';
fit_pwa_public_headers('application/manifest+json; charset=utf-8');
if ($_SERVER['REQUEST_METHOD']==='HEAD') exit;
$pwa=fit_pwa_public();
// The manifest id resolves against the origin, unlike scope or start_url.
// A subdirectory install must not claim a different app at the site root.
$folder=dirname($_SERVER['SCRIPT_NAME']??'/manifest.php');
$id='/';
foreach (explode('/',$folder) as $part) {
    $segment=rawurldecode($part);
    if ($segment!=='' && $segment!=='.' && $segment!=='..') $id.=rawurlencode($segment).'/';
}
$icons=[];
foreach ([[192,'any'],[512,'any'],[512,'maskable']] as [$size,$purpose]) {
    $icons[]=['src'=>'./app-icon.php?size='.$size.'&v='.$pwa['iconVersion'],'type'=>'image/png',
        'sizes'=>$size.'x'.$size,'purpose'=>$purpose];
}
echo json_encode([
    'id'=>$id,'scope'=>'./','start_url'=>'./','display'=>'standalone','lang'=>'en',
    'name'=>$pwa['name'],'short_name'=>$pwa['shortName'],'description'=>$pwa['description'],
    'theme_color'=>$pwa['theme'],'background_color'=>$pwa['background'],
    'categories'=>['fitness','health','lifestyle'],'icons'=>$icons,
    'shortcuts'=>[
        ['name'=>'Log a meal','short_name'=>'Meal','url'=>'./#quick-meal'],
        ['name'=>'Add a progress photo','short_name'=>'Photo','url'=>'./#quick-photo'],
        ['name'=>'Workout','url'=>'./#workout'],
    ],
],JSON_UNESCAPED_SLASHES|JSON_UNESCAPED_UNICODE);
