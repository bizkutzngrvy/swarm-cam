/* Places overlay.html on the test stage and scales the 1920 x 1080 stage to the window. */
(function () {
  var q = new URLSearchParams(location.search);
  var num = function (k, d) { var v = parseInt(q.get(k), 10); return isNaN(v) ? d : v; };
  var air = document.getElementById('air');
  var parts = [];
  if (q.get('live') !== '1') parts.push('sample=1');
  if (q.get('look')) parts.push('look=' + encodeURIComponent(q.get('look')));
  air.src = '../overlay.html' + (parts.length ? '?' + parts.join('&') : '');
  air.style.left = num('x', 24) + 'px';
  air.style.top = num('y', 420) + 'px';
  air.style.width = num('w', 480) + 'px';
  air.style.height = num('h', 620) + 'px';
  var stage = document.getElementById('stage');
  var fit = function () {
    var s = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
    stage.style.transform = 'scale(' + s + ')';
  };
  window.addEventListener('resize', fit);
  fit();
})();
