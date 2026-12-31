<?php
declare(strict_types=1);
if (!defined('FITNESS_API')) { http_response_code(404); exit; }
function fit_setup_owner(): ?string
{
    // Early local databases could predate the installation marker.
    if (!fit_mysql() && !fit_row("SELECT 1 FROM sqlite_master WHERE type='table' AND name='fit_installed'")) return null;
    return fit_row('SELECT owner FROM fit_installed WHERE done=1')['owner']??null;
}
function fit_change_role(PDO $db,array $actor,array $data): never
{
    $id=$data['id']??null;
    $role=$data['role']??null;
    $previous=$data['previousRole']??null;
    $roles=['customer','coach','trainer','admin'];
    if (!is_string($id)||$id===''||$id===$actor['id']) fit_fail(400,'Select another member.');
    if (!in_array($role,$roles,true)||!in_array($previous,$roles,true)) fit_fail(422,'Choose a valid role.');
    if ($id===fit_setup_owner()) fit_fail(403,'The site owner must remain an administrator.');
    $mysql=fit_mysql();
    $db->beginTransaction();
    try {
        // Lock the actor and target together so two admins cannot both
        // demote one another on the basis of stale authorizations.
        if (!$mysql) $db->prepare('UPDATE fit_users SET version=version WHERE id=?')->execute([$id]);
        $q=$db->prepare('SELECT u.id,u.admin,u.version,u.disabled,u.mode,r.member_role FROM fit_users u
            LEFT JOIN fit_member_roles r ON r.user_id=u.id WHERE u.id IN (?,?) ORDER BY u.id'.($mysql?' FOR UPDATE':''));
        $q->execute([$actor['id'],$id]);
        $rows=array_column($q->fetchAll(PDO::FETCH_ASSOC),null,'id');
        $current=$rows[$actor['id']]??null;
        $target=$rows[$id]??null;
        if (!$current||$current['disabled']||!$current['admin']||(int)$current['version']!==$_SESSION['version']) {
            $db->rollBack();
            fit_fail(403,'Administrator access required.');
        }
        if (!$target||$target['disabled']||fit_role($target)!==$previous||$previous===$role) {
            $db->rollBack();
            fit_fail(409,'Account unavailable or already changed. Refresh the members list.');
        }
        $mode=in_array($target['mode'],fit_role_modes($role),true)?$target['mode']:'workout';
        $db->prepare('UPDATE fit_users SET admin=?,mode=?,version=version+1 WHERE id=?')
            ->execute([(int)($role==='admin'),$mode,$id]);
        $db->prepare('DELETE FROM fit_member_roles WHERE user_id=?')->execute([$id]);
        if (in_array($role,['coach','trainer'],true)) {
            $db->prepare('INSERT INTO fit_member_roles (user_id,member_role) VALUES (?,?)')->execute([$id,$role]);
        }
        $db->commit();
    } catch (Throwable $e) {
        if ($db->inTransaction()) $db->rollBack();
        throw $e;
    }
    fit_ok(['id'=>$id,'role'=>$role]);
}
function fitness_admin(string $action,array $data): never {
    $owner=fit_admin();
    $db=fit_db();
    if ($action==='admin-role') fit_change_role($db,$owner,$data);
    if ($action==='admin-users') {
        $page=max(0,min(100000,(int)($data['page']??0)));
        $q=$db->prepare('SELECT u.id,u.name,u.email,u.admin,u.disabled,u.mode,u.created,u.last_login,
            (u.vp3_id IS NOT NULL) AS linked,r.member_role FROM fit_users u
            LEFT JOIN fit_member_roles r ON r.user_id=u.id ORDER BY u.created DESC,u.id LIMIT 25 OFFSET ?');
        $q->bindValue(1,$page*25,PDO::PARAM_INT);
        $q->execute();
        $siteOwner=fit_setup_owner();
        $users=[];
        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $row) {
            $row['role']=fit_role($row);
            $row['owner']=$row['id']===$siteOwner;
            if (!in_array($row['mode'],fit_role_modes($row['role']),true)) $row['mode']='workout';
            unset($row['member_role']);
            $users[]=$row;
        }
        fit_ok(['users'=>$users,'page'=>$page,'total'=>(int)$db->query('SELECT COUNT(*) FROM fit_users')->fetchColumn()]);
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
