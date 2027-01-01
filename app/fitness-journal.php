<?php
declare(strict_types=1);
if (!defined('FITNESS_API')) { http_response_code(404); exit; }

// One independent version per account, equipment and collection. Updates
// require the last read version, even if the other device cleared a list.
function fitness_journal(string $action, array $data): never {
    $owner = fit_user()['id'];
    if (($data['account'] ?? '') !== $owner) fit_fail(409,'The active account changed. Reload and try again.');
    $db = fit_db();
    if (!fit_mysql()) $db->exec('CREATE TABLE IF NOT EXISTS fitness_journal (
        owner TEXT NOT NULL, collection TEXT NOT NULL, version INTEGER NOT NULL,
        content TEXT NOT NULL, modified INTEGER NOT NULL, PRIMARY KEY(owner,collection))');
    if ($action === 'journal-list') {
        $stmt = $db->prepare('SELECT * FROM fitness_journal WHERE owner=?');
        $stmt->execute([$owner]);
        $items = [];
        while ($row = $stmt->fetch(PDO::FETCH_ASSOC)) {
            $items[$row['collection']] = [
                'version'=>(int)$row['version'],'modified'=>(int)$row['modified'],
                'rows'=>json_decode(fit_open($row['content']),true,64,JSON_THROW_ON_ERROR)
            ];
        }
        fit_ok(['items'=>(object)$items]);
    }
    if ($action !== 'journal-save') fit_fail(404,'Unknown collection action.');
    $key = $data['key'] ?? '';
    if (!is_string($key) || !preg_match('/^vp3\.fitness\.(r4|chair\.r5)\.(sessions|sets|plans)$/D',$key,$parts)) fit_fail(422,'Unknown workout collection.');
    $rows = $data['rows'] ?? null;
    $version = $data['version'] ?? null;
    if (!is_int($version) || $version<0 || $version>=9007199254740991 ||
        !is_array($rows) || !array_is_list($rows) || count($rows)>10000) {
        fit_fail(422,'Invalid workout data.');
    }

    // Permit workout summaries only. Never persist checkpoints, camera data
    // or other unknown fields embedded in a nominally valid summary.
    $fields = static fn($v,array $allow) => is_array($v) && !array_diff(array_keys($v),$allow);
    $number = static fn($v) => (is_float($v)||is_int($v)) && is_finite((float)$v) && $v>=0 && $v<=1e12;
    $date = static fn($v) => is_int($v) && $v>=0 && $v<=8640000000000000;
    $seconds = static fn($v) => is_int($v) && $v>0 && $v<=86400;
    $name = static fn($v) => is_string($v) && strlen($v)<=512 && trim($v)!=='' &&
        !preg_match('/[\x00-\x1F\x7F]|^\s*[=+@-]/',$v);
    $id = static fn($v) => is_string($v) && preg_match('/^[a-zA-Z0-9_.-]{1,100}$/D',$v);
    $list = static fn($v) => is_array($v) && array_is_list($v) && count($v)<=1200;
    $station = static fn($v) => !array_key_exists('station',$v) ||
        in_array($v['station'],['auto','frame','chair','free'],true);
    $rule = static function($g,bool $sequence) use($fields,$seconds,$name,$station) {
        if (!is_array($g) || !$seconds($g['seconds']??null)) return false;
        if (($g['kind']??null)==='move') {
            if (!$name($g['move']??null)||!$station($g)) return false;
            if (!$sequence) return $fields($g,['kind','move','seconds','station']);
            if (!$fields($g,['kind','move','seconds','station','targets28'])) return false;
            if (!array_key_exists('targets28',$g)) return true;
            // These are member-approved guide targets, never observed reps or loads.
            $t=$g['targets28'];
            if (!$fields($t,['reps','left','right','rest'])||count($t)!==4||
                !is_int($t['reps']??null)||$t['reps']<0||$t['reps']>999||
                !is_int($t['rest']??null)||$t['rest']<0||$t['rest']>3600)return false;
            foreach (['left','right'] as $hand) {
                $v=$t[$hand];
                if($v!==null&&(!(is_float($v)||is_int($v))||!is_finite((float)$v)||$v<0||$v>500))return false;
            }
            return true;
        }
        return !$sequence && $fields($g,['kind','key','side','seconds']) && ($g['kind']??null)==='muscle' &&
            is_int($g['key']??null) && $g['key']>=0 && $g['key']<12 && in_array($g['side']??null,[0,1,2],true);
    };
    $seen = [];
    foreach ($rows as $r) {
        if (!is_array($r)) fit_fail(422,'Invalid entry.');
        if ($parts[2]!=='sets') {
            if (!$id($r['id']??null) || isset($seen[$r['id']])) fit_fail(422,'Invalid or duplicate workout ID.');
            $seen[$r['id']] = true;
        }
        switch ($parts[2]) {
          case 'sessions':
            $ok=$fields($r,['id','workspace','start','kind','total','plan','goals','active','sustained','longest','moves','snapshot','energy','effort','auto18','strength19','station28','guide28','excluded28','partner30','reps30','originalStart30']) &&
                (!array_key_exists('originalStart30',$r)||$date($r['originalStart30'])) &&
                (!array_key_exists('partner30',$r)||($r['partner30']===true&&($r['kind']??0)===1)) &&
                (!array_key_exists('reps30',$r)||(!empty($r['partner30'])&&is_int($r['reps30'])&&$r['reps30']>=0&&$r['reps30']<=1200)) &&
                (!array_key_exists('excluded28',$r)||$r['excluded28']===true) &&
                ($r['workspace']??null)==='workout' && (!array_key_exists('snapshot',$r)||$r['snapshot']===false) &&
                $date($r['start']??null) && $number($r['total']??null) && in_array($r['kind']??null,[1,2],true) &&
                (($r['plan']??null)==='' || $name($r['plan']??null)) && $list($r['goals']??null) && $list($r['moves']??null);
            if (!$ok) break;
            foreach (['active','sustained','longest'] as $metric) {
                $arr=$r[$metric]??null;
                if (!$list($arr)||count($arr)!==24||count(array_filter($arr,$number))!==24) {$ok=false;break;}
            }
            foreach ($r['goals'] as $g) {
                if (!$fields($g,['label','value','target']) || !$name($g['label']??null) ||
                    !$number($g['value']??null) || !$seconds($g['target']??null)) {$ok=false;break;}
            }
            foreach ($r['moves'] as $m) {
                if (!$list($m)||count($m)!==2||!$name($m[0])||!$number($m[1])) {$ok=false;break;}
            }
            // Only bounded rep summaries can sync. Keep wrist traces, camera
            // templates and user-assigned profile labels on the tracking device.
            if (array_key_exists('auto18',$r)) {
                $labels=['Dumbbell curl','Arm curl','Lateral raise','Shoulder press','Seated curl',
                    'Seated lateral raise','Seated shoulder press','Knee drive','Side bend','Hip hinge',
                    'Squat','Lunge','Push-up','Leg extension','Knee lift',
                    'Bicycle','High bicycle','Double tuck','Rolling tuck'];
                if (!$list($r['auto18'])) {$ok=false; break;}
                foreach ($r['auto18'] as $rep) {
                    if (!$list($rep)||count($rep)!==9||
                        !$number($rep[0])||!in_array($rep[1],$labels,true)||
                        !in_array($rep[2],['left','right','both'],true)||
                        !$number($rep[3])||$rep[3]>1000||
                        !$number($rep[4])||$rep[4]<.5||$rep[4]>30||
                        !is_int($rep[5])||$rep[5]<0||$rep[5]>180||
                        !is_int($rep[6])||$rep[6]<0||$rep[6]>100||
                        ($rep[7]!==null&&(!$number($rep[7])||$rep[7]>7200))||
                        !in_array($rep[8],['manual','matched','mixed','none'],true)) {
                        $ok=false; break;
                    }
                }
                if (!$ok) break;
            }
            // Only bounded guide outcomes sync. Local restart data, poses, traces
            // and video remain outside the server journal and report projection.
            if (array_key_exists('station28',$r)) {
                $stations=$r['station28'];
                if (!$list($stations)||count($stations)!==count($r['auto18']??[])) {$ok=false;break;}
                foreach($stations as $s)if(!in_array($s,['free','frame','chair','unknown'],true)){$ok=false;break;}
                if(!$ok)break;
            }
            if (array_key_exists('guide28',$r)) {
                $guide=$r['guide28'];
                if(!$fields($guide,['version','steps'])||($guide['version']??null)!==1||
                    !$list($guide['steps']??null)){$ok=false;break;}
                foreach($guide['steps'] as $step){
                    if(!$fields($step,['move','station','seconds','target','state','reason','targets28'])||
                       !$name($step['move']??null)||!$number($step['seconds']??null)||
                       $step['seconds']>$r['total']+.002||!$seconds($step['target']??null)||
                       !in_array($step['state']??null,['partial','skipped','complete','changed'],true)||
                       !in_array($step['reason']??null,['fixed','adaptive','routine','random'],true)||
                       !in_array($step['station']??null,['free','frame','chair'],true)||
                       (array_key_exists('targets28',$step)&&!$rule(['kind'=>'move','move'=>$step['move'],
                       'seconds'=>$step['target'],'targets28'=>$step['targets28']],true))) {$ok=false;break;}
                }
                if(!$ok)break;
            }
            // R19 optional summary. Explicitly reject traces, media and profile names.
            if (array_key_exists('strength19',$r)) {
                $s19=$r['strength19'];
                if (!$fields($s19,['reps','peak','end','released','sets21'])||!$list($s19['reps']??null)||
                    count($s19['reps'])!==count($r['auto18']??[])) {$ok=false;break;}
                if (count($s19)!==1+(int)array_key_exists('sets21',$s19)) {
                    foreach (['peak','end','released'] as $metric) {
                        $scores=$s19[$metric]??null;
                        if (!$list($scores)||count($scores)!==24) {$ok=false;break;}
                        foreach ($scores as $percent) {
                            if (!is_int($percent)||$percent<0||$percent>100) {$ok=false;break;}
                        }
                        if (!$ok) break;
                    }
                    if (!$ok) break;
                    for ($j=0;$j<24;$j++) {
                        if ($s19['end'][$j]>$s19['peak'][$j]||
                            $s19['released'][$j]+$s19['end'][$j]>$s19['peak'][$j]+1) {$ok=false;break;}
                    }
                    if (!$ok) break;
                }
                // Per-rep intervals. Reject additional fields, unsorted or repeated
                // muscle indices, excess observation times and raw samples.
                if (array_key_exists('sets21',$s19)) {
                    $spans=$s19['sets21'];
                    if (!$list($spans)||count($spans)!==count($s19['reps'])) {$ok=false;break;}
                    foreach ($spans as $index=>$span) {
                        if ($span===null) continue;
                        if (!$list($span)||count($span)<4||count($span)>52||count($span)%2||
                            !in_array($span[0],[0,1],true)||!is_int($span[1])||$span[1]<0||
                            $span[1]>(int)round($r['auto18'][$index][4]*1000)) {$ok=false;break;}
                        foreach ([2,3] as $k) {
                            if ($span[$k]!==null&&(!is_int($span[$k])||$span[$k]<0||$span[$k]>180)) {$ok=false;break;}
                        }
                        if (!$ok) break;
                        $last=-1;
                        for ($k=4;$k<count($span);$k+=2) {
                            if (!is_int($span[$k])||$span[$k]<=$last||$span[$k]>=24||
                                !is_int($span[$k+1])||$span[$k+1]<=0||$span[$k+1]>$span[1]) {$ok=false;break;}
                            $last=$span[$k];
                        }
                        if (!$ok) break;
                    }
                    if (!$ok) break;
                }
                foreach ($s19['reps'] as $index=>$pair) {
                    if ($pair===null) continue;
                    if (!$list($pair)||count($pair)!==9||
                        !in_array($pair[6],[0,1],true)) {$ok=false;break;}
                    foreach ([0,1] as $side) {
                        $pounds=$pair[$side];$speed=$pair[2+$side];$score=$pair[4+$side];$origin=$pair[7+$side];
                        if (!$number($pounds)||$pounds>500||
                            ($speed!==null&&(!$number($speed)||$speed>350))||
                            ($score!==null&&(!is_int($score)||$score<0||$score>100||$origin!==2))||
                            !in_array($origin,[0,1,2,3],true)||(in_array($origin,[0,3],true)!==($pounds==0))) {$ok=false;break;}
                    }
                    if (!$ok||abs($pair[0]+$pair[1]-$r['auto18'][$index][3])>.051) {$ok=false;break;}
                }
                if (!$ok) break;
            }
            if (array_key_exists('effort',$r)) {
                $e=$r['effort'];
                if ($r['kind']!==1||!$fields($e,['v','points','details','phase'])||($e['v']??0)!==1||
                    !$list($e['points']??null)||count($e['points'])!==24||!$list($e['details']??null)) {$ok=false;break;}
                if (array_key_exists('phase',$e)) {
                    // One bounded aggregate for each of 24 sides. No
                    // movement samples, strings or media in this record.
                    $bands=$e['phase'];
                    if (!$list($bands) || count($bands)!==3) {$ok=false;break;}
                    foreach($bands as $band) {
                        if (!$list($band)||count($band)!==24||count(array_filter($band,$number))!==24) {$ok=false;break;}
                    }
                    if (!$ok) break;
                    for($j=0;$j<24;$j++){
                        if ($bands[0][$j]+$bands[1][$j]+$bands[2][$j]>min($r['active'][$j],$r['total'])+.003) {$ok=false;break;}
                    }
                    if (!$ok) break;
                }
                $seenMoves=[];$secs=0;$score=0;
                foreach($e['points'] as $pt) if(!$number($pt)||$pt>$r['total']*1.875+.01) {$ok=false;break;}
                foreach($e['details'] as $d){
                    if(!$list($d)||count($d)!==6||count(array_filter($d,$number))!==6||
                       !is_int($d[0])||isset($seenMoves[$d[0]])||!isset($r['moves'][$d[0]])||
                       $r['moves'][$d[0]][0]==='Unclassified'||$d[5]>$r['moves'][$d[0]][1]+.002||
                       $d[1]>$d[5]*1.875+.01||!is_int($d[2])||$d[2]>$d[5]*3+1||$d[3]>360||$d[4]>100){
                        $ok=false;break;
                    }
                    $seenMoves[$d[0]]=true;$secs+=$d[5];$score+=$d[1];
                }
                if (!$ok||$secs>$r['total']+.002*count($seenMoves)+.01||
                    abs(array_sum($e['points'])/24-$score)>.002*count($seenMoves)+.01){$ok=false;break;}
            }
            if (array_key_exists('energy',$r)) {
                if (!$list($r['energy']) || $r['kind']!==1) {$ok=false;break;}
                $used=[];
                foreach ($r['energy'] as $e) {
                    if (!$list($e)||count($e)!==3||!is_int($e[0])||isset($used[$e[0]])||
                        !isset($r['moves'][$e[0]])||$r['moves'][$e[0]][0]==='Unclassified'||
                        !$number($e[1])||$e[1]>$r['moves'][$e[0]][1]*.43+.001||
                        !in_array($e[2],['ball','light','moderate','stretch','yoga'],true)) {$ok=false;break;}
                    $used[$e[0]]=true;
                }
            }
            break;
          case 'plans':
            $ok=$fields($r,['id','name','total','station','rules','sequence','difficulty','rating']) &&
                (!array_key_exists('difficulty',$r) || in_array($r['difficulty'],['easy','moderate','difficult'],true)) &&
                (!array_key_exists('rating',$r) || (is_int($r['rating']) && $r['rating']>=1 && $r['rating']<=5)) &&
                $name($r['name']??null) &&
                (($r['total']??null)===0 || $seconds($r['total']??null)) && $station($r) &&
                $list($r['rules']??null) && (!array_key_exists('sequence',$r)||$list($r['sequence'])) &&
                ($r['total'] || $r['rules'] || !empty($r['sequence']));
            if (!$ok) break;
            foreach ($r['rules'] as $g) if (!$rule($g,false)) {$ok=false;break;}
            foreach ($r['sequence']??[] as $g) if (!$rule($g,true)) {$ok=false;break;}
            break;
          case 'sets':
            $ok=$fields($r,['name','date','count','lb']) && $name($r['name']??null) && $date($r['date']??null) &&
                is_int($r['count']??null) && $r['count']>0 && $r['count']<=1e9 &&
                is_int($r['lb']??null) && $r['lb']>=0 && $r['lb']<=100;
            break;
        }
        if (!$ok) fit_fail(422,'Check the '.$parts[2].' before saving.');
    }
    $payload=json_encode($rows,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR);
    if (strlen($payload)>1536*1024) fit_fail(413,'This collection exceeds the cloud sync limit. Export your history to keep a copy.');
    $stamp=time();
    if (!$version) {
        $q=$db->prepare('INSERT INTO fitness_journal(owner,collection,version,content,modified) VALUES(?,?,1,?,?)');
        try {
            $q->execute([$owner,$key,fit_seal($payload),$stamp]);
        } catch (PDOException $e) {
            if (!fit_duplicate($e)) throw $e;
            fit_fail(409,'Another device updated this collection. Review both versions in your account.');
        }
    } else {
        $q=$db->prepare('UPDATE fitness_journal SET version=version+1,content=?,modified=? WHERE owner=? AND collection=? AND version=?');
        $q->execute([fit_seal($payload),$stamp,$owner,$key,$version]);
    }
    if ($q->rowCount()!==1) fit_fail(409,'Another device updated this collection. Review both versions in your account.');
    fit_ok(['version'=>$version+1,'modified'=>$stamp]);
}
