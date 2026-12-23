// Used by: web/05-editor.html, mobile/05-editor.html
// Demo content and simulated delays live here. Replace them with real API calls.
class Screen extends ScreenLogic {
  state = { hi: '', panel: '', busy: false, note: '', tab: 'code', save: 0, file: 0 };
  later(ms, next) {
    clearTimeout(this.t);
    this.t = setTimeout(() => this.setState(next), ms);
  }
  componentWillUnmount() {
    clearTimeout(this.t);
  }
  renderVals() {
    const S = this.state;
    const code = [
      ['\\documentclass', '{resume}', ''],
      ['\\begin', '{document}', ''],
      ['\\name', '{Asha Rao}', 'head'],
      ['\\role', '{Full-stack developer}', 'head'],
      ['', '', ''],
      ['\\section', '{Projects}', 'Projects'],
      ['\\entry', '{Weather Desk}{Live demo}', 'Projects'],
      ['\\point', '{Shows city forecasts}', 'Projects'],
      ['\\point', '{Saves favourite places}', 'Projects'],
      ['', '', ''],
      ['\\section', '{Experience}', 'Experience'],
      ['\\entry', '{Web intern}{Campus Lab}', 'Experience'],
      ['\\point', '{Built event sign-up pages}', 'Experience'],
      ['', '', ''],
      ['\\section', '{Education}', 'Education'],
      ['\\entry', '{B.E. Computer Science and IT}', 'Education'],
      ['', '', ''],
      ['\\section', '{Tech stack}', 'Tech stack'],
      ['\\list', '{Python, FastAPI, React, MongoDB}', 'Tech stack'],
      ['\\end', '{document}', ''],
    ].map(([c, r, id], i) => ({
      n: i + 1,
      c,
      r,
      d: i * 0.03 + 's',
      bg: id && S.hi === id ? 'var(--muted)' : 'transparent',
      on: () => this.setState({ hi: id }),
    }));
    const secs = [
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
    ].map(([t, lines]) => ({
      t,
      lines,
      bg: S.hi === t ? 'var(--highlight)' : 'transparent',
      on: () => this.setState({ hi: t }),
    }));
    const names = ['main.tex', 'projects.md', 'education.md'],
      bodies = [
        '',
        '# Projects\n\n- Weather Desk, live demo\n- Shows city forecasts from a public API\n- Saves favourite places for each user\n\n## Read from\n- weather-desk.png',
        '# Education\n\n- B.E. Computer Science and IT\n- Third year\n\n## Read from\n- marksheet.pdf',
      ];
    const tabs = names.map((n, i) => ({
      n,
      on: S.file === i ? 'true' : 'false',
      bg: S.file === i ? 'var(--umber)' : 'transparent',
      fg: S.file === i ? 'var(--ground)' : 'var(--cream)',
      pick: () => this.setState({ file: i }),
    }));
    const ask = (note) => () => {
      this.setState({ busy: true, panel: '', note: '' });
      this.later(1900, { busy: false, note });
    };
    return {
      tabs,
      isTex: S.file === 0,
      isMd: S.file > 0,
      mdBody: bodies[S.file],
      where: S.hi && S.hi !== 'head' ? S.hi : S.hi ? 'Name and role' : 'main.tex',
      code,
      secs,
      busy: S.busy,
      headBg: S.hi === 'head' ? 'var(--highlight)' : 'transparent',
      headOn: () => this.setState({ hi: 'head' }),
      off: () => this.setState({ hi: '' }),
      status: S.busy ? 'Compiling' : S.note || 'Compiled',
      ats: S.panel === 'ats',
      help: S.panel === 'help',
      tAts: () => this.setState({ panel: S.panel === 'ats' ? '' : 'ats' }),
      tHelp: () => this.setState({ panel: S.panel === 'help' ? '' : 'help' }),
      shut: () => this.setState({ panel: '' }),
      fix: ask('Error fixed'),
      fit: ask('Fits one page'),
      trim: ask('Points shortened'),
      isCode: S.tab === 'code',
      isPdf: S.tab === 'pdf',
      toCode: () => this.setState({ tab: 'code' }),
      toPdf: () => this.setState({ tab: 'pdf' }),
      slide: S.tab === 'code' ? 'translateX(0)' : 'translateX(100%)',
      saveText: ['Download PDF', 'Saving', 'Saved'][S.save],
      save: () => {
        this.setState({ save: 1 });
        this.later(1100, { save: 2 });
      },
    };
  }
}

mountScreen(Screen);
