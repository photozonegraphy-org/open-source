if (!process.env.PZ_API_KEY) throw Error("Set PZ_API_KEY in the environment first.");
const response = await fetch("http://127.0.0.1:8787/v1/chat/completions", {
  method: "POST",
  headers: { Authorization: "Bearer " + process.env.PZ_API_KEY, "Content-Type": "application/json" },
  body: JSON.stringify({
    model: "photozone",
    messages: [{ role: "user", content: process.argv.slice(2).join(" ") || "Hello!" }],
  }),
});
const result = await response.json();
if (!response.ok) throw Error(result.error?.message);
console.log(result.choices[0].message.content);
