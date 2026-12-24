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

function answer(system, user) {
  if (system.startsWith("You file")) return JSON.stringify(sorted(user));
  if (system.startsWith("You turn"))
    return JSON.stringify({
      sections: [{ kind: "education", entries: [{ title: "B.E. Computer Science" }] }],
    });
  if (system.startsWith("You fix")) {
    const tex = between(user, "Document:\n<user_data>\n", "\n</user_data>");
    return `\`\`\`latex\n${tex.replaceAll("\\badcommand", "")}\n\`\`\``;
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
  const [system, user] = JSON.parse(body).messages.map((m) =>
    typeof m.content === "string" ? m.content : m.content[0].text,
  );
  await new Promise((done) => setTimeout(done, 600)); // long enough to see the waiting state
  response.setHeader("Content-Type", "text/event-stream");
  response.end(
    `data: ${JSON.stringify({
      choices: [{ finish_reason: "stop", delta: { content: answer(system, user) } }],
    })}\n\ndata: [DONE]\n\n`,
  );
}).listen(PORT, "127.0.0.1");
