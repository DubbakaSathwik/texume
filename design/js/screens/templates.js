// Used by: web/03-templates.html, mobile/03-templates.html
// Demo content and simulated delays live here. Replace them with real API calls.
class Screen extends ScreenLogic {
  state = { up: 0, f: 'All' };
  later(ms, next) {
    clearTimeout(this.t);
    this.t = setTimeout(() => this.setState(next), ms);
  }
  componentWillUnmount() {
    clearTimeout(this.t);
  }
  renderVals() {
    const u = this.state.up,
      f = this.state.f,
      tags = ['Formal', 'Formal', 'Formal', 'Dense', 'Bold', 'Formal', 'Student'];
    const v = {
      idle: u === 0,
      reading: u === 1,
      ready: u === 2,
      add: () => {
        this.setState({ up: 1 });
        this.later(2800, { up: 2 });
      },
    };
    tags.forEach((t, i) => {
      v['d' + i] = f === 'All' || f === t ? 'flex' : 'none';
    });
    v.chips = ['All', 'Formal', 'Dense', 'Bold', 'Student'].map((t) => ({
      t,
      on: f === t ? 'true' : 'false',
      bg: f === t ? 'var(--umber)' : 'transparent',
      fg: f === t ? 'var(--ground)' : 'var(--ink)',
      pick: () => this.setState({ f: t }),
    }));
    return v;
  }
}

mountScreen(Screen);
