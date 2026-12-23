/*
 * Texume prototype runtime. Runs each screen's <template> with its logic class.
 * It is for this prototype only: when you rebuild in a framework, port the
 * template markup and the screen class, and drop this file.
 *
 * Template syntax
 *   {{ path }}                         value from renderVals() (dotted lookup)
 *   <sc-if value="{{ flag }}">         renders its children when flag is truthy
 *   <sc-for list="{{ rows }}" as="r">  repeats its children for each item
 *   onClick / onChange / onMouseEnter / onMouseLeave="{{ handler }}"
 */
(function () {
  const { h, render, Fragment, Component } = window.preact;
  const HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;
  const WHOLE = /^\s*\{\{\s*([^}]+?)\s*\}\}\s*$/;
  const EVENTS = { onclick: 'onClick', onchange: 'onInput', onmouseenter: 'onMouseEnter', onmouseleave: 'onMouseLeave' };
  const BOOLEAN = new Set(['inert', 'checked', 'disabled', 'open']);

  const lookup = (path, scope) => {
    if (path === 'true') return true;
    if (path === 'false') return false;
    return path.split('.').reduce((v, key) => (v == null ? undefined : v[key]), scope);
  };
  const compileValue = (text) => {
    const whole = text.match(WHOLE);
    if (whole) return (scope) => lookup(whole[1], scope);
    if (!text.includes('{{')) return () => text;
    return (scope) => text.replace(HOLE, (_, path) => lookup(path, scope) ?? '');
  };
  const compileText = (text) => {
    const parts = text.split(HOLE); // even = literal, odd = path
    return (scope) => parts.map((p, i) => (i % 2 ? lookup(p, scope) ?? '' : p)).join('');
  };
  const compileAll = (node) => [...node.childNodes].map(compile).filter(Boolean);

  function compile(node) {
    if (node.nodeType === 3) return compileText(node.nodeValue);
    if (node.nodeType !== 1) return null;
    const tag = node.localName;
    const kids = compileAll(node);
    if (tag === 'sc-if') {
      const test = compileValue(node.getAttribute('value'));
      return (scope) => (test(scope) ? h(Fragment, null, ...kids.map((k) => k(scope))) : null);
    }
    if (tag === 'sc-for') {
      const list = compileValue(node.getAttribute('list'));
      const name = node.getAttribute('as');
      return (scope) => h(Fragment, null, ...(list(scope) || []).map((item) => {
        const inner = Object.assign(Object.create(scope), { [name]: item });
        return h(Fragment, null, ...kids.map((k) => k(inner)));
      }));
    }
    const attrs = [...node.attributes].map((a) => {
      const key = EVENTS[a.name] || a.name;
      if (BOOLEAN.has(a.name) && a.value === '') return [key, () => true];
      return [key, compileValue(a.value)];
    });
    return (scope) => {
      const props = {};
      for (const [key, get] of attrs) props[key] = get(scope);
      return h(tag, props, ...kids.map((k) => k(scope)));
    };
  }

  // Base class for every screen: state, setState(patch | fn), renderVals()
  window.ScreenLogic = class ScreenLogic extends Component {};
  window.mountScreen = function (Screen) {
    const nodes = compileAll(document.getElementById('screen').content);
    Screen.prototype.render = function () {
      const scope = this.renderVals();
      return h(Fragment, null, ...nodes.map((n) => n(scope)));
    };
    render(h(Screen, null), document.getElementById('app'));
  };
})();
