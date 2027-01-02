<?php
declare(strict_types=1);
define('FITNESS_API',true);
require_once __DIR__.'/fitness-pwa.php';
fit_pwa_public_headers('image/png');
$size=$_GET['size']??'192';
if (!in_array($size,['180','192','512'],true)) { http_response_code(404); exit; }
$pwa=fit_pwa_public();
$png=false;
if ($pwa['customIcon']) {
    $file=fit_data_path().'/pwa-icon-'.$pwa['iconVersion']."-$size.png";
    if (!is_link($file)&&is_file($file)) $png=@file_get_contents($file);
}
if (!$png) $png=@file_get_contents(__DIR__."/home/pwa/icon-$size.png");
if (!$png) { http_response_code(404); exit; }
header('Content-Length: '.strlen($png));
if ($_SERVER['REQUEST_METHOD']==='GET') echo $png;
