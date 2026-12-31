<?php
declare(strict_types=1);
if (!defined('FITNESS_API')) { http_response_code(404); exit; }
function fitness_admin(string $action,array $data): never {
    $owner=fit_admin();
    $db=fit_db();
    if ($action==='admin-users') {
        $page=max(0,min(100000,(int)($data['page']??0)));
        $q=$db->prepare('SELECT id,name,email,admin,disabled,mode,created,last_login,(vp3_id IS NOT NULL) AS linked FROM fit_users ORDER BY created DESC,id LIMIT 25 OFFSET ?');
        $q->bindValue(1,$page*25,PDO::PARAM_INT);
        $q->execute();
        fit_ok(['users'=>$q->fetchAll(PDO::FETCH_ASSOC),'page'=>$page,'total'=>(int)$db->query('SELECT COUNT(*) FROM fit_users')->fetchColumn()]);
    }
    if ($action==='admin-access') {
        $id=$data['id']??null;
        if (!is_string($id)||$id===$owner['id']||!is_bool($data['disabled']??null)) fit_fail(400,'Invalid member selection.');
        $q=$db->prepare('UPDATE fit_users SET disabled=?,version=version+1 WHERE admin=0 AND id=? AND disabled<>?');
        $v=(int)$data['disabled'];
        $q->execute([$v,$id,$v]);
        if ($q->rowCount()!==1) fit_fail(409,'Account unavailable or already changed.');
        fit_ok();
    }
    if ($action==='admin-bridge') {
        $path=__DIR__.'/vp3-bridge.php';
        if(!is_file($path)) fit_fail(404,'The VP3 registration file is unavailable.');
        require $path;
        fit_ok(['archive'=>($data['package']??'')==='report23'?fitness_report_update23():fitness_registration_source()]);
    }
    fit_fail(404,'Unknown administration action.');
}
