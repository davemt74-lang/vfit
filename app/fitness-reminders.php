<?php
declare(strict_types=1);

// Run from the hosting account every five minutes using the same PHP runtime
// and FITNESS_DATA_DIR as the site. No public URL, tokens or request inputs.
if (PHP_SAPI!=='cli') { http_response_code(404); exit; }
if (PHP_VERSION_ID<80100) { fwrite(STDERR,"Use PHP 8.1 or newer.\n"); exit(1); }
umask(0077);
ini_set('display_errors','0');
$_SERVER['DOCUMENT_ROOT']=__DIR__;
define('FITNESS_API',true);
require_once __DIR__.'/fitness-auth.php';
require_once __DIR__.'/fitness-pwa.php';
require_once __DIR__.'/fitness-push.php';

function fit_push_cycle(int $now,callable $send): array
{
    $result=['accepted'=>0,'failed'=>0,'skipped'=>0];
    if (!fit_pwa_public()['notifications']) return $result;
    if (!fit_push_ready()) throw new RuntimeException('Push prerequisites missing.');
    if (!fit_push_table()) return $result;
    $db=fit_db();
    $q=$db->prepare('SELECT d.*,u.version,u.disabled FROM fit_push_devices d LEFT JOIN fit_users u ON u.id=d.owner
        WHERE d.due<=? ORDER BY d.due,d.device LIMIT 250');
    $q->execute([$now]);
    $rows=$q->fetchAll();
    foreach ($rows as $row) {
        if (!fit_pwa_public()['notifications']) break;
        if (!isset($row['version']) || (int)$row['version']!==(int)$row['account_version'] || $row['disabled']) {
            fit_push_remove($row);
            $result['skipped']++;
            continue;
        }
        try {
            $data=fit_push_open($row);
            // Claim once before transport. A network timeout is ambiguous and
            // must not turn a single reminder into several notifications.
            $due=(int)$row['due'];
            $fresh=($now-$due)<900;
            $last=$fresh?$due:(int)$row['last_sent'];
            $next=fit_push_due($data['time'],$data['zone'],$now,$last);
            $revision=bin2hex(random_bytes(16));
            $claim=$db->prepare('UPDATE fit_push_devices SET revision=?,due=?,last_sent=? WHERE device=? AND revision=? AND due=?');
            $claim->execute([$revision,$next,$last,$row['device'],$row['revision'],$due]);
            if (!$fresh || $claim->rowCount()!==1) {
                $result['skipped']++;
                continue;
            }
            $row['revision']=$revision;
            $status=fit_push_deliver($row,$data,$send);
            $result[in_array($status,[200,201,202],true)?'accepted':'failed']++;
        } catch (Throwable) {
            $result['failed']++;
        }
    }
    return $result;
}

function fit_reminder_main(): int
{
    $path=fit_data_path();
    if (!$path || !is_dir($path) || is_link($path) || !is_file($path.'/encryption.key')) {
        fwrite(STDERR,"Use the installed site's private Fitness directory. Check FITNESS_DATA_DIR.\n");
        return 1;
    }
    $run=fit_dir().'/push-worker.lock';
    if (is_link($run) || !($lock=fopen($run,'c'))) throw new RuntimeException('Worker unavailable.');
    if (!flock($lock,LOCK_EX|LOCK_NB)) return 0;
    try {
        $stats=fit_push_cycle(time(),'fit_push_send');
        $stamp=fit_dir().'/push-worker.last';
        if (is_link($stamp) || !touch($stamp)) throw new RuntimeException('Worker status unavailable.');
        printf("Fitness reminders: %d accepted, %d failed, %d skipped.\n",$stats['accepted'],$stats['failed'],$stats['skipped']);
        return $stats['failed']?1:0;
    } finally { fclose($lock); }
}

if (realpath($_SERVER['SCRIPT_FILENAME']??'')===__FILE__) {
    try { exit(fit_reminder_main()); }
    catch (Throwable) { fwrite(STDERR,"Fitness reminders unavailable. Check PHP, the private folder and the database.\n"); exit(1); }
}
