// Loads the Tableau dashboard on /lab/aviation-reliability as the reader reaches it, on screens of 1000 px and up.
// This is Tableau's own Share-dialog code (viz_v1.js), built from the values the page carries
// (src/lib/aviation/dashboard.mjs). Inside a closed fold the place has no size, so nothing loads until it is opened.
(() => {
  const place = document.querySelector('.flight-dashboard');
  if (!place || !('IntersectionObserver' in window) || !window.matchMedia('(min-width: 1000px)').matches) return;
  const d = place.dataset;
  function load() {
    const holder = document.createElement('div');
    holder.className = 'tableauPlaceholder';
    holder.id = 'flight-dashboard-viz';
    holder.style.position = 'relative';
    const viz = document.createElement('object');
    viz.className = 'tableauViz';
    viz.style.display = 'none';
    const params = {
      host_url: d.host, embed_code_version: '3', site_root: '', name: d.name, tabs: 'no', toolbar: 'yes', static_image: d.static,
      animate_transition: 'yes', display_static_image: 'yes', display_spinner: 'yes', display_overlay: 'yes', display_count: 'yes', language: 'en-US',
    };
    for (const [name, value] of Object.entries(params)) {
      const param = document.createElement('param');
      param.setAttribute('name', name);
      param.setAttribute('value', value);
      viz.appendChild(param);
    }
    holder.appendChild(viz);
    place.appendChild(holder);
    const wide = holder.offsetWidth >= Number(d.min);
    viz.style.width = wide ? d.wideW : d.narrowW;
    viz.style.height = wide ? d.wideH : d.narrowH;
    const script = document.createElement('script');
    script.src = d.script;
    holder.insertBefore(script, viz);
  }
  // Once, as it comes within 400 px of the screen.
  const seen = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    seen.disconnect();
    load();
  }, { rootMargin: '400px 0px' });
  seen.observe(place);
})();
