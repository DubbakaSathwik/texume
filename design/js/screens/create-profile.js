// Used by: web/02-create-profile.html, mobile/02-create-profile.html
// Demo content and simulated delays live here. Replace them with real API calls.
class Screen extends ScreenLogic {
  state = {
    prof: 'Developer',
    name: 'Asha Rao',
    email: 'asha@example.com',
    role: 'Full-stack developer',
    site: 'asharao.example',
    git: 'github.com/asharao',
    note: 'PDF, image or DOCX',
  };
  later(ms, next) {
    clearTimeout(this.t);
    this.t = setTimeout(() => this.setState(next), ms);
  }
  componentWillUnmount() {
    clearTimeout(this.t);
  }
  renderVals() {
    const v = { ...this.state };
    ['prof', 'name', 'email', 'role', 'site', 'git'].forEach((k) => {
      v['set_' + k] = (e) => this.setState({ [k]: e.target.value });
    });
    v.file = (e) => {
      const f = e.target.files[0];
      if (!f) return;
      this.setState({ note: 'Reading ' + f.name });
      this.later(1800, { note: f.name + ' is attached' });
    };
    return v;
  }
}

mountScreen(Screen);
