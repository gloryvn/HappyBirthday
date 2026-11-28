/* Điều phối 3 giai đoạn: chào mừng -> bánh kem -> ấn bản lưu bút */
const w = ms => new Promise(r => setTimeout(r, ms));
const go = id => document.querySelectorAll('.stage').forEach(s => s.classList.toggle('on', s.id === id));
let fired = false, galleryBuilt = false;

function setup() {
  Object.entries(CONFIG.colors).forEach(([k, v]) => document.documentElement.style.setProperty('--' + k, v));
  document.title = 'Happy Birthday, ' + CONFIG.name + '!';
  const st = $('#stars');
  for (let i = 0; i < 26; i++) {
    const s = document.createElement('i');
    s.style.cssText = `left:${Math.random() * 100}%;top:${Math.random() * 100}%;--z:${1.8 + Math.random() * 2.4}px;--d:${Math.random() * 4}s`;
    st.appendChild(s);
  }
  $('#t2').textContent = CONFIG.welcomeSub;
  $('#openBtn').textContent = CONFIG.openLabel;
  $('#s2 h2').textContent = CONFIG.cakeTitle;
  $('#s2 > p').textContent = CONFIG.cakeHint;
  $('#fin h2').textContent = CONFIG.doneTitle;
  $('#fin p').textContent = CONFIG.doneSub;
  $('#revealBtn').textContent = CONFIG.revealLabel;
  $('#heroP').textContent = CONFIG.heroText;
  $('#wishes').innerHTML = CONFIG.wishes.map(t => `<p>${t}</p>`).join('');
  $('#last').innerHTML = CONFIG.lastMessage.map(t => `<p>${t}</p>`).join('');
  $('#final h2').textContent = CONFIG.finalTitle;
  $('#final > p').textContent = CONFIG.finalSub;
  $('#replay').textContent = CONFIG.replayLabel;
  const floaters = matchMedia('(max-width:760px)').matches ? 5 : 8;
  document.querySelectorAll('.fls').forEach(e => FX.floaters(e, floaters));
  FX.reveal($('#s3'));
}

async function intro() {
  ['#t2', '#openBtn', '#gift'].forEach(s => $(s).classList.remove('show', 'open'));
  document.querySelectorAll('#stars i').forEach(i => i.classList.remove('on'));
  await w(450);
  await FX.type($('#t1'), CONFIG.welcomeText, 50);
  document.querySelectorAll('#stars i').forEach((s, i) => setTimeout(() => s.classList.add('on'), i * 95));
  await w(1050); $('#gift').classList.add('show');
  await w(900); $('#t2').classList.add('show');
  await w(650); $('#openBtn').classList.add('show');
}

$('#openBtn').onclick = async () => {
  Sound.init(); Sound.giftOpen && Sound.giftOpen(); $('#openBtn').classList.remove('show');
  Gallery.preloadAll && Gallery.preloadAll({ urgent: true });
  const g = $('#gift'), r = g.getBoundingClientRect(); g.classList.add('open');
  FX.burst(r.left + r.width / 2, r.top + 40, 28, 's', 5.5);
  FX.burst(r.left + r.width / 2, r.top + 40, 12, 'h', 4.5);
  await w(1450); go('s2'); Cake.start();
};

$('#revealBtn').onclick = () => {
  Cake.stop(); go('s3'); $('#s3').scrollTop = 0;
  if (!galleryBuilt) { Gallery.build(); FX.reveal($('#s3')); galleryBuilt = true; }
  FX.confetti(85); FX.fireworks(3000); Sound.chime();
  w(850).then(() => FX.type($('#heroT'), 'Happy Birthday, ' + CONFIG.name + '!', 65));
};

$('#scrollBtn').onclick = () => {
  Sound.blip && Sound.blip(2);
  $('#gal').scrollIntoView({ behavior: 'smooth' });
};

function openEnvelope() {
  const env = $('#env');
  if (env.classList.contains('open')) return;
  env.classList.add('open');
  Sound.envelopeOpen && Sound.envelopeOpen();
  setTimeout(() => env.scrollIntoView({ behavior: 'smooth', block: 'center' }), 600);
  setTimeout(() => {
    const r = env.getBoundingClientRect();
    FX.burst(r.left + r.width / 2, r.top, 22, 'h', 4.5);
  }, 2800);
}
$('#env').onclick = openEnvelope;
$('#env').addEventListener('keydown', e => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openEnvelope(); }
});

new IntersectionObserver(([e]) => {
  if (e.isIntersecting && !fired) { fired = true; FX.fireworks(2600); }
}, { root: $('#s3'), threshold: .5 }).observe($('#final'));

$('#replay').onclick = () => {
  Gallery.close(); FX.clear(); fired = false; Cake.reset(); $('#env').classList.remove('open'); $('#heroT').textContent = '';
  document.body.classList.remove('s3-scrolled');
  document.querySelectorAll('.rv.in').forEach(e => e.classList.remove('in'));
  go('s1'); setTimeout(() => $('#s3').scrollTop = 0, 1000); intro();
};

$('#snd').onclick = () => Sound.toggle();
setup(); intro();
setTimeout(() => Gallery.preloadAll && Gallery.preloadAll(), 450);
