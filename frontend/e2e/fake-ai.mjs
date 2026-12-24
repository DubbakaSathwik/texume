/**
 * Stands in for NVIDIA in the browser tests: same address and reply shape, prepared answers.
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
  // Rebuilding a picture: hand back the example the prompt contains, in another colour.
  const example = between(user, "```latex\n", "```").replace("\\large\\bf", "\\Large\\bf");
  return `\`\`\`latex\n${example}\`\`\`\n{"section_order": ["projects"], "closest": "classic"}`;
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
