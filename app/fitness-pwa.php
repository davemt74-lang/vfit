<?php
declare(strict_types=1);
if (!defined('FITNESS_API')) { http_response_code(404); exit; }

// Public pages must be readable before the installer has run. Never start a
// session, initialize storage, or look up a member to render a manifest.
if (PHP_VERSION_ID>=80100) require_once __DIR__.'/fitness-auth.php';

const FIT_PWA_DEFAULTS = [
    'name'=>'VP3 Fitness','shortName'=>'VP3 Fitness',
    'description'=>'Track your workouts, meals and progress with VP3 Fitness.',
    'theme'=>'#090b09','background'=>'#090b09',
    'install'=>true,'notifications'=>false,
    'iconVersion'=>'default','customIcon'=>false,'revision'=>'0',
];
const FIT_PWA_SIZES = [180,192,512];

function fit_pwa_fields(array $input): array
{
    $output=[];
    foreach (['name'=>48,'shortName'=>12,'description'=>180] as $key=>$limit) {
        $text=fit_text($input[$key]??null);
        if (!preg_match('/^[^<>\p{Cc}\p{Zl}\p{Zp}]{1,'.$limit.'}$/uD',$text) || !preg_match('/\S/u',$text)) {
            throw new InvalidArgumentException("Use plain text for $key (1–$limit characters).");
        }
        $output[$key]=$text;
    }
    foreach (['theme','background'] as $key) {
        $color=fit_text($input[$key]??null);
        if (!preg_match('/^#[a-f0-9]{6}$/iD',$color)) throw new InvalidArgumentException('Choose a valid six-digit color.');
        $output[$key]=strtolower($color);
    }
    foreach (['install','notifications'] as $key) {
        if (!is_bool($input[$key]??null)) throw new InvalidArgumentException('Choose an on or off setting.');
        $output[$key]=$input[$key];
    }
    return $output;
}

function fit_pwa_read(string $dir): array
{
    $path=$dir.'/pwa-settings.json';
    if (is_link($path)) throw new RuntimeException('Invalid settings path.');
    if (!file_exists($path)) return FIT_PWA_DEFAULTS;
    if (!is_file($path)) throw new RuntimeException('Invalid settings file.');
    $saved=json_decode((string)@file_get_contents($path,false,null,0,4096),true,4,JSON_THROW_ON_ERROR);
    $revision=fit_text($saved['revision']??null);
    $version=fit_text($saved['iconVersion']??null);
    if (!preg_match('/^[a-f0-9]{32}$/D',$revision) ||
        ($version!=='default'&&!preg_match('/^[a-f0-9]{32}$/D',$version))) {
        throw new RuntimeException('Invalid settings version.');
    }
    return fit_pwa_fields($saved)+['iconVersion'=>$version,'customIcon'=>$version!=='default','revision'=>$revision];
}

function fit_pwa_public(): array
{
    if (PHP_VERSION_ID>=80100) {
        try {
            $dir=fit_data_path();
            if ($dir && !is_link($dir) && is_dir($dir) && (@fileperms($dir)&0077)===0) {
                return fit_pwa_read($dir);
            }
        } catch (Throwable $e) {
            // Invalid metadata must not break sign-in or turn on alerts.
        }
    }
    return FIT_PWA_DEFAULTS;
}

function fit_pwa_png_chunk(string $type,string $body): string
{
    return pack('N',strlen($body)).$type.$body.pack('N',crc32($type.$body));
}

// Accept the bounded 8-bit RGB(A) output of the editor's square canvases.
// Rebuild only image data. Drop EXIF, text, profiles and trailing payloads
// without requiring the optional GD extension on a shared PHP host.
function fit_pwa_png(string $url,int $size): string
{
    $bad='Choose another image. Fitness could not read the resized PNG icon.';
    $prefix='data:image/png;base64,';
    if (!str_starts_with($url,$prefix)||strlen($url)>6*$size*$size+8192) throw new InvalidArgumentException($bad);
    $signature="\x89PNG\r\n\x1a\n";
    $data=base64_decode(substr($url,strlen($prefix)),true);
    if ($data===false||!str_starts_with($data,$signature)) throw new InvalidArgumentException($bad);
    $idat='';
    $end=false;
    for ($p=8,$n=strlen($data); $p+12<=$n; $p+=$length+12) {
        $length=unpack('N',$data,$p)[1];
        if ($length>$n-$p-12) throw new InvalidArgumentException($bad);
        $type=substr($data,$p+4,4);
        $bytes=substr($data,$p+8,$length);
        if (pack('N',crc32($type.$bytes))!==substr($data,$p+8+$length,4)) throw new InvalidArgumentException($bad);
        if ($p===8) {
            if ($type!=='IHDR'||$length!==13||substr($bytes,0,9)!==pack('NNC',$size,$size,8)
                ||!in_array(ord($bytes[9]),[2,6],true)||substr($bytes,10)!=="\0\0\0") throw new InvalidArgumentException($bad);
            $ihdr=$bytes;
        } elseif ($type==='IDAT') {
            $idat.=$bytes;
        } elseif ($type==='IEND') {
            $end=$length===0 && $p+12===$n;
            break;
        } elseif (!preg_match('/^[a-z][A-Za-z]{3}$/D',$type)||in_array($type,['acTL','fcTL','fdAT'],true)) {
            throw new InvalidArgumentException($bad);
        }
    }
    if (!$end||$idat==='') throw new InvalidArgumentException($bad);
    $row=$size*(ord($ihdr[9])===6?4:3)+1;
    $pixels=@gzuncompress($idat,$row*$size);
    if ($pixels===false||strlen($pixels)!==$row*$size) throw new InvalidArgumentException($bad);
    for ($p=0;$p<strlen($pixels);$p+=$row) if (ord($pixels[$p])>4) throw new InvalidArgumentException($bad);
    return $signature.fit_pwa_png_chunk('IHDR',$ihdr).fit_pwa_png_chunk('IDAT',gzcompress($pixels)).fit_pwa_png_chunk('IEND','');
}

function fit_pwa_icons(array $data): ?array
{
    if (!array_key_exists('icon',$data)) return null; // Keep the current icon.
    if ($data['icon']===null) return []; // Restore the built-in images.
    if (!is_array($data['icon'])||count($data['icon'])!==count(FIT_PWA_SIZES)) throw new InvalidArgumentException('Choose a complete app icon.');
    if (!function_exists('gzuncompress')||!function_exists('gzcompress')) fit_fail(503,'Enable PHP zlib to upload a custom icon.');
    $icons=[];
    foreach (FIT_PWA_SIZES as $size) $icons[$size]=fit_pwa_png(fit_text($data['icon'][$size]??null),$size);
    return $icons;
}

function fit_pwa_save(string $dir,array $data): array
{
    try {
        $next=fit_pwa_fields($data);
        $icons=fit_pwa_icons($data);
    } catch (InvalidArgumentException $e) {
        fit_fail(422,$e->getMessage());
    }
    $path=$dir.'/pwa-settings.json';
    $guard=$dir.'/.pwa.lock';
    if (is_link($guard)||!($lock=fopen($guard,'c'))||!flock($lock,LOCK_EX)) throw new RuntimeException('Settings lock unavailable.');
    $cleanup=[];
    try {
        $old=fit_pwa_read($dir);
        if (($data['revision']??null)!==$old['revision']) fit_fail(409,'Another administrator changed the app settings. Reload before saving.');
        $rev=bin2hex(random_bytes(16));
        $version=$icons===null?$old['iconVersion']:($icons?$rev:'default');
        $next+=['iconVersion'=>$version,'customIcon'=>$version!=='default','revision'=>$rev];
        // Publish the metadata only after all three images have been written.
        foreach ($icons??[] as $size=>$bytes) {
            $file=$dir."/pwa-icon-$rev-$size.png";
            $cleanup[]=$file;
            if (file_put_contents($file,$bytes)!==strlen($bytes)) throw new RuntimeException('Icon not saved.');
        }
        $json=json_encode($next,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR);
        $tmp=$path.'.'.$rev;
        $cleanup[]=$tmp;
        if (file_put_contents($tmp,$json)!==strlen($json)||!rename($tmp,$path)) throw new RuntimeException('Settings not saved.');
        $cleanup=[];
        if ($old['customIcon']&&$old['iconVersion']!==$version) {
            foreach (FIT_PWA_SIZES as $size) $cleanup[]=$dir.'/pwa-icon-'.$old['iconVersion']."-$size.png";
        }
        return $next;
    } finally {
        foreach ($cleanup as $file) @unlink($file);
        fclose($lock);
    }
}

function fitness_pwa(string $action,array $data): never
{
    fit_admin();
    if (!in_array($action,['admin-pwa','admin-pwa-save'],true)) fit_fail(404,'Unknown app setting.');
    try {
        $settings=$action==='admin-pwa'?fit_pwa_read(fit_dir()):fit_pwa_save(fit_dir(),$data);
    } catch (Throwable $e) {
        fit_fail(503,'App settings unavailable. Check the private Fitness folder and its pwa-settings.json file.');
    }
    fit_ok(['pwa'=>$settings]);
}

function fit_pwa_public_headers(string $mime): void
{
    header('Content-Type: '.$mime);
    header('Cache-Control: public, no-cache');
    header('X-Content-Type-Options: nosniff');
    header('Cross-Origin-Resource-Policy: same-origin');
    header('Referrer-Policy: no-referrer');
    if (!in_array($_SERVER['REQUEST_METHOD']??'',['GET','HEAD'],true)) {
        header('Allow: GET, HEAD');
        http_response_code(405);
        exit;
    }
}
