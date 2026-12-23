// Used by: web/06-ai-fill.html, mobile/06-ai-fill.html
// Demo content and simulated delays live here. Replace them with real API calls.
class Screen extends ScreenLogic {
  state = {
    step: 0,
    on: { Projects: true, Experience: true, Education: true, 'Tech stack': true },
    cert: '',
    note: '',
  };
  renderVals() {
    const S = this.state,
      all = [
        [
          'Projects',
          [
            'Weather Desk, live demo',
            'Shows city forecasts from a public API',
            'Saves favourite places for each user',
          ],
        ],
        ['Experience', ['Web intern, Campus Lab', 'Built the event sign-up pages']],
        ['Education', ['B.E. Computer Science and IT']],
        ['Tech stack', ['Python, FastAPI, React, MongoDB']],
      ];
    const picks = all.map(([t]) => ({
      t,
      src: {
        Projects: 'projects.md, weather-desk.png',
        Experience: 'experience.md',
        Education: 'education.md, marksheet.pdf',
        'Tech stack': 'tech-stack.md',
      }[t],
      on: !!S.on[t],
      flip: () => this.setState({ on: { ...S.on, [t]: !S.on[t] } }),
    }));
    const list = all.filter(([t]) => S.on[t]);
    if (S.step === 2 && S.cert.trim()) list.push(['Certifications', [S.cert.trim()]]);
    const secs = list.map(([t, lines], i) => ({
      t,
      real: S.step === 2,
      ghost: S.step !== 2,
      lines: lines.map((x, j) => ({
        x,
        d: 0.25 + i * 0.3 + j * 0.12 + 's',
        w: Math.min(96, 30 + x.length * 1.4) + '%',
      })),
    }));
    return {
      picks,
      secs,
      s0: S.step === 0,
      s1: S.step === 1,
      s2: S.step === 2,
      p1: S.step > 0 ? 'scaleX(1)' : 'scaleX(0)',
      p2: S.step > 1 ? 'scaleX(1)' : 'scaleX(0)',
      note: S.note || 'PDF, image, MD or TXT',
      cfile: (e) => {
        const f = e.target.files[0];
        if (!f) return;
        this.setState({ note: 'Reading ' + f.name });
        clearTimeout(this.t);
        this.t = setTimeout(
          () =>
            this.setState({
              note: f.name + ' read',
              cert: f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '),
            }),
          1600,
        );
      },
      cert: S.cert,
      setCert: (e) => this.setState({ cert: e.target.value }),
      next: () => this.setState({ step: 1 }),
      fill: () => this.setState({ step: 2 }),
      skip: () => this.setState({ step: 2, cert: '' }),
      again: () => this.setState({ step: 0 }),
    };
  }
  componentWillUnmount() {
    clearTimeout(this.t);
  }
}

mountScreen(Screen);
