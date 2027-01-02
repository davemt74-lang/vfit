<?php
declare(strict_types=1);
if (!defined('FITNESS_API')) { http_response_code(404); exit; }

// Private member sync. Keep learning separate from the recording vault, Training
// examples, workout journal and VP3 reports. Only normalized data crosses devices.
function learn32_fields(mixed $x,array $required,array $optional=[]):bool {
    return is_array($x) && !array_diff($required,array_keys($x)) && !array_diff(array_keys($x),$required,$optional);
}
function learn32_number(mixed $v,float $min,float $max):bool {
    return (is_float($v)||is_int($v)) && is_finite($v) && $v>=$min && $v<=$max;
}
function learn32_label(mixed $v,int $max):bool {
    return is_string($v)&&trim($v)===$v&&$v!==''&&strlen($v)<=4*$max&&preg_match_all('/./us',$v)<=$max
        &&!preg_match('/[\x00-\x1F\x7F<>]/',$v);
}
function learn32_id(mixed $x):bool {
    return is_string($x)&&preg_match('/^[A-Za-z0-9_.-]{1,100}$/D',$x)===1;
}
function learn32_list(mixed $a,int $cap):bool {
    return is_array($a)&&array_is_list($a)&&count($a)<=$cap;
}
function learn32_cue(mixed $x):bool {
    return in_array($x['drill']??null,['Squat','Alternate','Spot','Boxing','Curls'],true)
        && in_array($x['side']??'unspecified',['left','right','legs','unspecified'],true)
        && in_array($x['station']??'partner',['free','chair','frame','partner'],true)
        && learn32_number($x['range']??null,0,180)&&learn32_number($x['tempo']??null,.001,16);
}
// Mirror the studio's polygon rules so that restoring one malformed room
// cannot make every saved layout unreadable on the receiving device.
function learn32_room(array $room):bool {
    $poly=$room['boundary']??[];
    $n=count($poly);
    if (!$n) return true;
    if ($n<3) return false;
    $turn=static fn($a,$b,$c)=>(($b[0]-$a[0])*($c[1]-$a[1])-($b[1]-$a[1])*($c[0]-$a[0]))<=>0;
    $between=static fn($a,$b,$p)=>min($a[0],$b[0])<=$p[0]&&max($a[0],$b[0])>=$p[0]
        &&min($a[1],$b[1])<=$p[1]&&max($a[1],$b[1])>=$p[1];
    $area=0;
    foreach ($poly as $i=>$a) {
        $b=$poly[($i+1)%$n];
        if ($a==$b) return false;
        $area+=$a[0]*$b[1]-$a[1]*$b[0];
        for ($j=$i+2;$j<$n;++$j) {
            if (($j+1)%$n===$i) continue;
            $c=$poly[$j]; $d=$poly[($j+1)%$n];
            $s=$turn($a,$b,$c); $t=$turn($a,$b,$d); $u=$turn($c,$d,$a); $v=$turn($c,$d,$b);
            if (($s*$t<0&&$u*$v<0)||(!$s&&$between($a,$b,$c))||(!$t&&$between($a,$b,$d))
                ||(!$u&&$between($c,$d,$a))||(!$v&&$between($c,$d,$b))) return false;
        }
    }
    if (abs($area)<.02) return false;
    foreach ($room['items'] as [,, $p]) {
        $inside=false;
        foreach ($poly as $i=>$a) {
            $b=$poly[($i+1)%$n];
            if (!$turn($a,$b,$p)&&$between($a,$b,$p)) {$inside=true;break;}
            if (($a[1]>$p[1])!==($b[1]>$p[1])&&$p[0]<($b[0]-$a[0])*($p[1]-$a[1])/($b[1]-$a[1])+$a[0]) {
                $inside=!$inside;
            }
        }
        if (!$inside) return false;
    }
    return true;
}
function learn32_valid(string $k,mixed $x):bool {
    if (!is_array($x)) return false;
    if ($k==='pairs') return learn32_fields($x,['id','workout','start','end','drill','range','tempo'],['side','station'])
        && learn32_id($x['id'])&&learn32_id($x['workout'])&&learn32_cue($x)
        && learn32_number($x['start'],0,86400)&&learn32_number($x['end'],0,86400)&&$x['end']>$x['start'];
    if ($k==='loads') return learn32_fields($x,['name','lb'])&&learn32_label($x['name'],24)&&learn32_number($x['lb'],.1,500);
    if ($k==='rooms') {
        if (!learn32_fields($x,['id','name','revision','width','depth','items'],['boundary'])
            || !is_string($x['id']) || !preg_match('/^[a-f0-9]{32}$/D',$x['id']) || !learn32_label($x['name'],48)
            || !is_int($x['revision'])||$x['revision']<1||$x['revision']>9007199254740991
            || !learn32_number($x['width'],.5,30) || !learn32_number($x['depth'],.5,30)
            || !learn32_list($x['items'],24) || !learn32_list($x['boundary']??[],16)) return false;
        $point=static fn($p)=>learn32_list($p,2)&&count($p)===2&&learn32_number($p[0],0,$x['width'])&&learn32_number($p[1],0,$x['depth']);
        foreach ($x['boundary']??[] as $p) if (!$point($p)) return false;
        $seen=[];
        foreach ($x['items'] as $item) {
            if (!learn32_list($item,3)||count($item)!==3||!in_array($item[0],['Chair','Frame','Mat'],true)
                ||!learn32_id($item[1])||str_contains($item[1],'.')||isset($seen[$item[1]])||!$point($item[2])) return false;
            $seen[$item[1]]=true;
        }
        return learn32_room($x);
    }
    if (!learn32_label($x['name']??null,64)) return false;
    if (str_starts_with($k,'moves')) {
        if (!learn32_fields($x,['name','station','seconds','seq','lb','targets'])||!learn32_label($x['name'],40)
            ||preg_match('/^[+@=-]/',$x['name'])||!in_array($x['station'],['free','frame','chair'],true)
            || !learn32_number($x['seconds'],.75,10.21)||!learn32_list($x['seq'],9)||count($x['seq'])!==9
            || !learn32_list($x['lb'],2)||count($x['lb'])!==2|| !learn32_list($x['targets'],12)) return false;
        foreach ($x['lb'] as $v) if (!learn32_number($v,0,500)) return false;
        foreach ($x['targets'] as $v) if (!is_int($v)||$v<0||$v>11) return false;
        foreach ($x['seq'] as $row) {
            if (!learn32_list($row,20)||count($row)!==20) return false;
            foreach ($row as $v) if (!learn32_number($v,-2,2)) return false;
        }
        return true;
    }
    if (!learn32_label($x['name'],36)||preg_match('/^[+@=-]/',$x['name'])||strtolower($x['name'])==='unclassified'
        ||!learn32_fields($x,['name','id','frames','hold'])||!learn32_id($x['id'])||!is_bool($x['hold'])
        ||!learn32_list($x['frames'],400)||count($x['frames'])<5) return false;
    $width=$k==='correctChair'?10:8;
    $t=null;
    foreach ($x['frames'] as $row) {
        if (!learn32_list($row,$width)||count($row)!==$width||!learn32_number($row[0],0,10)
            ||($t===null ? $row[0]!=0 : ($row[0]<=$t || $row[0]-$t>.602))) return false;
        $t=$row[0];
        foreach (array_slice($row,1,5) as $v) if (!learn32_number($v,-4,4)) return false;
        if (!learn32_number($row[6],-35,35)||!learn32_number($row[7],-10,10)) return false;
        if ($width===10&&(!learn32_number($row[8],0,1)||!learn32_number($row[9],0,1))) return false;
    }
    return $t>=.5;
}
function fitness_learning32(string $action,array $d):never {
    $owner=fit_user()['id'];
    if (($d['account']??null)!==$owner) fit_fail(409,'Reopen My account.');
    $limits=['pairs'=>72,'rooms'=>16,'loads'=>12,'movesChair'=>72,'movesFrame'=>72,'correctChair'=>36,'correctFrame'=>36];
    $k=$d['category']??'';
    if (!is_string($k)||!isset($limits[$k])) fit_fail(422,'Unknown category.');
    $read=$action==='learning32-read';
    if (!$read&&!in_array($action,['learning32-enable','learning32-save','learning32-delete'],true)) fit_fail(404,'Unknown operation.');
    if (!learn32_fields($d,['account','category'], $read?[]:['version','consent','rows'])) fit_fail(422,'Unexpected fields.');
    $version=$d['version']??null;
    $delete=$action==='learning32-delete';
    if (!$read) {
        if (($d['consent']??null)!==true) fit_fail(403,'Review this category first.');
        if (!is_int($version)||$version<0||$version>=9007199254740991) fit_fail(422,'Invalid revision.');
        $rows=$delete?[]:($d['rows']??null);
        if (!learn32_list($rows,$limits[$k])) fit_fail(422,'Check the number of saved examples.');
        $ids=[];$names=[];
        foreach ($rows as $x) {
            if (!learn32_valid($k,$x)) fit_fail(422,'An entry is invalid. Review the category on this device.');
            if ($k==='rooms'||str_starts_with($k,'correct')) {
                $name=$k==='rooms'?strtolower($x['name']):$x['name'];
                $names[$name]=($names[$name]??0)+1;
                if ($names[$name]>($k==='rooms'?1:3)) fit_fail(422,'Check duplicate names or repeated examples.');
            }
            if (isset($x['id'])) {
                if (isset($ids[$x['id']])) fit_fail(422,'Duplicate entry.');
                $ids[$x['id']]=true;
            }
        }
    }
    $db=fit_db(); $my=fit_mysql();
    if (!$my||!in_array('fit_learning32',$db->query("SHOW TABLES LIKE 'fit_learning32'")->fetchAll(PDO::FETCH_COLUMN),true)) {
        $member=$my?'CHAR(32) CHARACTER SET ascii COLLATE ascii_bin':'TEXT';
        $sealed=$my?'MEDIUMTEXT CHARACTER SET ascii COLLATE ascii_bin':'TEXT';
        $engine=$my?' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci':'';
        try {
            $db->exec("CREATE TABLE IF NOT EXISTS fit_learning32(owner $member NOT NULL, category VARCHAR(24) NOT NULL,
                revision BIGINT NOT NULL, enabled INTEGER NOT NULL, content $sealed NOT NULL,
                PRIMARY KEY(owner,category),FOREIGN KEY(owner) REFERENCES fit_users(id) ON DELETE CASCADE)$engine");
        } catch (PDOException $e) {
            if ($my&&in_array((int)($e->errorInfo[1]??0),[1044,1142,1143,1227],true)) {
                fit_fail(503,'Personal sync needs a database upgrade. Ask the site administrator to grant CREATE and REFERENCES on the Fitness database for first use.');
            }
            throw $e;
        }
    }
    // Keep a monotonic revision even after erasure. An offline client can never overwrite
    // an approved edit or revive an erased collection by retrying its former version.
    $key="learning32/$owner/$k/";
    if (!$read) {
        if ($my) {
            $db->exec('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
            $db->beginTransaction();
            fit_row('SELECT id FROM fit_users WHERE id=? FOR UPDATE',[$owner]);
        } else $db->exec('BEGIN IMMEDIATE');
    }
    try {
        if ((fit_current()['id']??'')!==$owner) fit_fail(401,'Sign in again.');
        $prior=fit_row('SELECT * FROM fit_learning32 WHERE owner=? AND category=?'.(!$read&&$my?' FOR UPDATE':''),[$owner,$k]);
        $v=(int)($prior['revision']??0);$enabled=!empty($prior['enabled']);
        if ($read) {
            $rows=[];
            if ($enabled) {
                $a=json_decode(fit_open($prior['content']),true,16,JSON_THROW_ON_ERROR);
                if ($a['key']!==$key.$v) throw new RuntimeException('Invalid category record');
                $rows=$a['rows'];
            }
        } else {
            if ($version!==$v || ($action==='learning32-save'&&!$enabled) || ($action==='learning32-enable'&&$enabled)) {
                fit_fail(409,'Account data changed. Compare the saved versions before continuing.');
            }
            ++$v;$enabled=!$delete;
            $payload=fit_seal(json_encode(['key'=>$key.$v,'rows'=>$rows],JSON_THROW_ON_ERROR));
            if ($prior) {
                $q=$db->prepare('UPDATE fit_learning32 SET revision=?,enabled=?,content=? WHERE owner=? AND category=? AND revision=?');
                $q->execute([$v,(int)$enabled,$payload,$owner,$k,$version]);
                if ($q->rowCount()!==1) fit_fail(409,'Another device saved first.');
            } else {
                $db->prepare('INSERT INTO fit_learning32(owner,category,revision,enabled,content) VALUES(?,?,?,?,?)')
                    ->execute([$owner,$k,$v,(int)$enabled,$payload]);
            }
            $my?$db->commit():$db->exec('COMMIT');
        }
        fit_ok(['category'=>$k,'enabled'=>$enabled,'version'=>$v,'rows'=>$rows]);
    } catch(Throwable $e) {
        if (!$read) {
            if ($my) {if($db->inTransaction())$db->rollBack();}
            else $db->exec('ROLLBACK');
        }
        throw $e;
    }
}
