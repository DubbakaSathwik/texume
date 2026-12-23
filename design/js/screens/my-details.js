// Used by: web/04-my-details.html, mobile/04-my-details.html
// Demo content and simulated delays live here. Replace them with real API calls.
class Screen extends ScreenLogic {
  state = {
    open: 'Education',
    step: 'paste',
    pick: {},
    text: {},
    view: {},
    fmt: 'md',
    reading: '',
    gfile: '',
    files: { Projects: ['weather-desk.png'], Education: ['marksheet.pdf'] },
  };
  later(ms, next) {
    clearTimeout(this.t);
    this.t = setTimeout(() => this.setState(next), ms);
  }
  componentWillUnmount() {
    clearTimeout(this.t);
  }
  renderVals() {
    const S = this.state,
      done = S.step === 'done';
    const data = [
      [
        'Projects',
        'Weather Desk. A weather website.',
        'Weather Desk, live demo. Shows city forecasts from a public API. Saves favourite places for each user.',
      ],
      ['Experience', 'Web intern.', 'Web intern, Campus Lab. Built the event sign-up pages.'],
      ['Education', 'B.E. Computer Science and IT. Third year.'],
      ['Tech stack', 'Python, React', 'Python, FastAPI, React, MongoDB'],
      ['Interests', 'Design systems, open source'],
      ['Hobbies', 'Video editing, sketching'],
    ];
    const seg = (on) => (on ? 'var(--paper)' : 'transparent');
    const rows = data.map(([n, old, nu]) => {
      const both = done && !!nu,
        which = both ? S.pick[n] || 'new' : 'old',
        key = n + which;
      const val = S.text[key] ?? (which === 'new' ? nu : old),
        files = S.files[n] || [],
        base = n.toLowerCase().replace(' ', '-');
      const lines = val
          .split(/(?<=[a-z0-9]{2})\.\s+/)
          .map((x) => x.replace(/\.$/, ''))
          .filter(Boolean),
        md = S.fmt === 'md',
        fv = S.view[n] === 'file';
      const body =
        (md
          ? '# ' + n + '\n\n' + lines.map((x) => '- ' + x).join('\n')
          : n.toUpperCase() + '\n\n' + lines.join('\n')) +
        (files.length
          ? (md ? '\n\n## Read from\n' : '\n\nREAD FROM\n') +
            files.map((x) => (md ? '- ' : '') + x).join('\n')
          : '');
      return {
        n,
        both,
        open: S.open === n,
        exp: S.open === n ? 'true' : 'false',
        turn: S.open === n ? 'rotate(180deg)' : 'rotate(0deg)',
        val,
        body,
        fname: base + '.' + S.fmt,
        count: files.length === 0 ? '' : files.length === 1 ? '1 file' : files.length + ' files',
        isText: !fv,
        isFile: fv,
        reading: S.reading === n,
        files: files.map((x) => ({
          x,
          rl: 'Remove ' + x,
          drop: () => this.setState({ files: { ...S.files, [n]: files.filter((y) => y !== x) } }),
        })),
        attach: (e) => {
          const f = e.target.files[0];
          if (!f) return;
          e.target.value = '';
          this.setState({ reading: n });
          this.later(1900, (s) => ({
            reading: '',
            files: { ...s.files, [n]: [...(s.files[n] || []).filter((y) => y !== f.name), f.name] },
          }));
        },
        edit: (e) => this.setState({ text: { ...this.state.text, [key]: e.target.value } }),
        toggle: () => this.setState({ open: S.open === n ? '' : n }),
        old: () => this.setState({ pick: { ...S.pick, [n]: 'old' } }),
        nu: () => this.setState({ pick: { ...S.pick, [n]: 'new' } }),
        toText: () => this.setState({ view: { ...S.view, [n]: '' } }),
        toFile: () => this.setState({ view: { ...S.view, [n]: 'file' } }),
        oldBg: seg(which === 'old'),
        newBg: seg(which === 'new'),
        tBg: seg(!fv),
        fBg: seg(fv),
      };
    });
    return {
      rows,
      paste: S.step === 'paste',
      sorting: S.step === 'sort',
      done,
      md: () => this.setState({ fmt: 'md' }),
      txt: () => this.setState({ fmt: 'txt' }),
      mdBg: seg(S.fmt === 'md'),
      txtBg: seg(S.fmt === 'txt'),
      gtext: S.gfile || 'Attach files',
      gattach: (e) => {
        const f = e.target.files[0];
        if (f) this.setState({ gfile: f.name });
      },
      sort: () => {
        this.setState({ step: 'sort' });
        this.later(2300, { step: 'done', open: 'Projects' });
      },
      again: () => this.setState({ step: 'paste', gfile: '' }),
    };
  }
}

mountScreen(Screen);
