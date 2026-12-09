// 보기(①~⑤) 배치: 실제 너비를 재서 3열/2열/1열 결정
function layoutChoices(root){
  root.querySelectorAll('.chs').forEach(function(box){
    box.classList.remove('c1','c2','c3');
    box.classList.add('measure');
    var W = box.clientWidth, gap = parseFloat(getComputedStyle(box).columnGap) || 16, max = 0;
    var items = box.querySelectorAll(':scope > .ch');
    items.forEach(function(c){ max = Math.max(max, c.getBoundingClientRect().width); });
    box.classList.remove('measure');
    var n = items.length, cls = 'c1';
    if (n >= 3 && max <= (W - 2 * gap) / 3) cls = (n === 4) ? 'c2' : 'c3';
    else if (n >= 2 && max <= (W - gap) / 2) cls = 'c2';
    box.classList.add(cls);
  });
}
