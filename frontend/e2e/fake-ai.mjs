/**
 * Stands in for the AI services in the browser tests: same address and reply shape, prepared answers.
 * It shows that the parts are joined. It says nothing about how well real AI does.
 */
import { createServer } from "node:http";

const PORT = Number(process.env.PORT ?? 8200);

const sorted = (text) => ({
  sections: [
    {
      kind: "projects",
      entries: [
        {
          title: "Weather Desk",
          subtitle: "Live demo",
          date: text.includes("(no year)") ? "2026" : "", // a made-up date, to be caught
          points: ["Shows city forecasts from a public API"],
        },
      ],
    },
    {
      kind: "experience",
      entries: [
        { title: "Web intern", subtitle: "Campus Lab", points: ["Built the event sign-up pages"] },
      ],
    },
    { kind: "tech_stack", items: ["Python", "React", "MongoDB"] },
  ],
});

const between = (text, start, end) => text.split(start).at(-1).split(end)[0];

function answer(system, user, model) {
  if (system.startsWith("You review a resume")) {
    const score = model.includes("gemini") ? 58 : model.includes("gpt") ? 64 : 71;
    return JSON.stringify({
      score,
      summary: "Clear projects, but few results. It fits a junior web role.",
      strengths: ["Weather Desk names a real public API.", "The tech stack is easy to scan."],
      layout: ["One page with clear headings."],
      missing: ["No dates next to the projects."],
      missing_words: ["Python", "Docker", "PostgreSQL"], // Python is there, so it is left out
      fix_first: ["Say how many people use Weather Desk."],
    });
  }
  if (system.startsWith("You are given separate reviews"))
    return JSON.stringify({
      score: 65,
      summary: "A clear start for a junior role that needs results and dates.",
      agree: ["All three like the clear projects."],
      differ: ["Gemini scores lower because dates are missing, and it seems right."],
      fix_first: ["Add dates to each project.", "Say how many people use Weather Desk."],
    });
  if (system.startsWith("You file")) return JSON.stringify(sorted(user));
  if (system.startsWith("You turn"))
    return JSON.stringify({
      sections: [{ kind: "education", entries: [{ title: "B.E. Computer Science" }] }],
    });
  if (system.startsWith("You fix")) {
    const tex = between(user, "Document:\n<user_data>\n", "\n</user_data>");
    return `\`\`\`latex\n${tex.replaceAll("\\badcommand", "")}\n\`\`\``;
  }
  if (system.startsWith("You advise"))
    return JSON.stringify({
      sections: [
        { kind: "objective", why: "Says at once which role you want." },
        { kind: "education", why: "You are still studying." },
        { kind: "projects", why: "Weather Desk is your strongest work." },
        { kind: "tech_stack", why: "Shows the tools you know." },
      ],
      leave_out: [{ kind: "hobbies", why: "Empty, and it adds little." }],
      tip: "Add a date to each project.",
    });
  if (system.startsWith("You write the objective"))
    return JSON.stringify({ text: "Seeks a web role using Python and React, trained at MIT." });
  if (system.startsWith("You help")) {
    const tex = between(user, "The document:\n<user_data>\n", "\n</user_data>");
    const change = (reply, old, next) =>
      `REPLY: ${reply}\n<<<<<<< FIND\n${old}\n=======\n${next}\n>>>>>>> REPLACE`;
    if (tex.includes("\\badcommand"))
      return change("That command does not exist, so I removed it.", "\\badcommand", "");
    const name = /\\resumeheader\{([^}]*)\}/.exec(tex)[1];
    if (user.endsWith("Add a prize"))
      return change(
        "I added a prize.",
        "\\end{document}",
        "\\section{Prizes}\n\\point{Won first prize at HackTown 2025}\n\\end{document}",
      );
    return `REPLY: ${name}, your resume is clear. Add one result to each project.`;
  }
  // Describing a picture: a design with a band and a sidebar.
  return JSON.stringify({
    font: "helvetica",
    name: { size_pt: 24, capitals: true },
    headings: { size_pt: 12, capitals: true, line: "below" },
    band: { color: "333333", height_mm: 36 },
    sidebar: {
      side: "left",
      color: "D9D9D9",
      width_percent: 35,
      sections: ["tech_stack"],
      contact: true,
    },
    section_order: ["projects"],
  });
}

createServer(async (request, response) => {
  let body = "";
  for await (const part of request) body += part;
  if (!body) return response.end("ok");
  const { messages, model } = JSON.parse(body);
  const [system, user] = messages.map((m) =>
    typeof m.content === "string" ? m.content : m.content[0].text,
  );
  await new Promise((done) => setTimeout(done, 600)); // long enough to see the waiting state
  response.setHeader("Content-Type", "text/event-stream");
  response.end(
    `data: ${JSON.stringify({
      choices: [{ finish_reason: "stop", delta: { content: answer(system, user, model) } }],
    })}\n\ndata: [DONE]\n\n`,
  );
}).listen(PORT, "127.0.0.1");
