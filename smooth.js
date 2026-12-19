'use strict';
// Keep the page light on iPad: decorative loops around the score frame pause while the frame is
// off screen (the mini scoreboard is showing then), so taps on the court get the whole frame budget.
(()=>{
 if(typeof window==='undefined'||!window.IntersectionObserver)return;
 const io=new IntersectionObserver(list=>list.forEach(e=>e.target.classList.toggle('sc-off',!e.isIntersecting)));
 document.querySelectorAll('.score-frame').forEach(f=>io.observe(f));
})();
