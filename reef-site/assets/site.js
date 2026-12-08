if('IntersectionObserver' in window){const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}}),{rootMargin:'0px 0px -8% 0px'});document.querySelectorAll('.rv').forEach(el=>io.observe(el))}else{document.querySelectorAll('.rv').forEach(el=>el.classList.add('in'))}
const nav=document.querySelector('.nav');addEventListener('scroll',()=>nav&&nav.classList.toggle('solid',scrollY>40),{passive:true});
(function(){const vs=[...document.querySelectorAll('.tri video')];vs.forEach(v=>{v.muted=true;v.setAttribute('muted','');v.addEventListener('playing',()=>{if(v.currentTime>0||v.readyState>2)v.classList.add('on')});v.addEventListener('timeupdate',()=>{if(v.currentTime>0)v.classList.add('on')})});
const go=()=>vs.forEach(v=>{const p=v.play();if(p&&p.catch)p.catch(()=>{})});go();
['touchstart','scroll','click'].forEach(ev=>addEventListener(ev,go,{once:true,passive:true}));
document.addEventListener('visibilitychange',()=>{if(!document.hidden)go()});
if('IntersectionObserver' in window){const o=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting)go()}));vs.forEach(v=>o.observe(v))}})();