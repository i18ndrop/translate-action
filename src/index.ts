import * as core from "@actions/core";
import * as exec from "@actions/exec";
import * as github from "@actions/github";
import * as fs from "fs";
import * as path from "path";

const API_BASE = "https://i18ndrop-api.i18ndrop.workers.dev";

interface TranslateResponse {
  success: boolean;
  results: Array<{
    lang: string;
    content: string;
    keyCount: number;
  }>;
  warnings: Array<{
    lang: string;
    key: string;
    type: string;
    message: string;
  }>;
  error?: string;
}

async function run(): Promise<void> {
  try {
    // Read inputs
    const apiKey = core.getInput("api_key", { required: true });
    const sourcePath = core.getInput("source", { required: true });
    const sourceLang = core.getInput("source_lang") || "en";
    const targets = core.getInput("targets", { required: true });
    const mode = core.getInput("mode") || "commit";
    const outputDir = core.getInput("output_dir") || "";
    const commitMessage = core.getInput("commit_message") || "chore(i18n): update translations via i18nDrop";

    const targetLangs = targets.split(",").map((t) => t.trim());

    // Validate
    if (!fs.existsSync(sourcePath)) {
      core.setFailed(`Source file not found: ${sourcePath}`);
      return;
    }

    const ext = path.extname(sourcePath);
    const format = detectFormat(ext);
    if (!format) {
      core.setFailed(`Unsupported file format: ${ext}`);
      return;
    }

    core.info(`📂 Source: ${sourcePath} (${format})`);
    core.info(`🌐 Translating to: ${targetLangs.join(", ")}`);

    // Read source file
    const content = fs.readFileSync(sourcePath, "utf-8");

    // Call i18nDrop API
    core.info("🔄 Calling i18nDrop API...");
    const response = await callTranslateAPI(apiKey, {
      sourceLang,
      targetLangs,
      content,
      format,
    });

    if (!response.success) {
      core.setFailed(`Translation failed: ${response.error}`);
      return;
    }

    // Write translated files
    const sourceDir = path.dirname(sourcePath);
    const outDir = outputDir || sourceDir;
    const translatedFiles: string[] = [];

    for (const result of response.results) {
      const outPath = path.join(outDir, `${result.lang}${ext}`);

      // Create directory if needed
      const dir = path.dirname(outPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      fs.writeFileSync(outPath, result.content, "utf-8");
      translatedFiles.push(outPath);
      core.info(`✅ ${result.lang}: ${outPath} (${result.keyCount} keys)`);
    }

    // Report warnings
    if (response.warnings.length > 0) {
      core.warning(`⚠️ ${response.warnings.length} QA warning(s) found`);
      for (const w of response.warnings) {
        core.warning(`  [${w.lang}] ${w.key}: ${w.message}`);
      }
    }

    // Set outputs
    core.setOutput("translated_files", translatedFiles.join(","));
    core.setOutput("warnings", JSON.stringify(response.warnings));

    // Commit or PR
    if (mode === "commit") {
      await commitChanges(translatedFiles, commitMessage);
    } else if (mode === "pr") {
      await createPR(translatedFiles, commitMessage, targetLangs);
    }

    core.info("🎉 Translation complete!");
  } catch (error) {
    if (error instanceof Error) {
      core.setFailed(error.message);
    }
  }
}

function detectFormat(ext: string): string | null {
  const formatMap: Record<string, string> = {
    ".json": "json",
    ".toml": "toml",
    ".yaml": "yaml",
    ".yml": "yaml",
  };
  return formatMap[ext] || null;
}

async function callTranslateAPI(
  apiKey: string,
  body: {
    sourceLang: string;
    targetLangs: string[];
    content: string;
    format: string;
  }
): Promise<TranslateResponse> {
  const response = await fetch(`${API_BASE}/translate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-API-Key": apiKey,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`API error (${response.status}): ${errorText}`);
  }

  return (await response.json()) as TranslateResponse;
}

async function commitChanges(
  files: string[],
  message: string
): Promise<void> {
  // Configure git
  await exec.exec("git", ["config", "user.name", "i18nDrop Bot"]);
  await exec.exec("git", ["config", "user.email", "bot@i18ndrop.com"]);

  // Stage files
  for (const file of files) {
    await exec.exec("git", ["add", file]);
  }

  // Check if there are changes
  let hasChanges = false;
  try {
    await exec.exec("git", ["diff", "--cached", "--quiet"]);
  } catch {
    hasChanges = true;
  }

  if (!hasChanges) {
    core.info("No changes to commit — translations are already up to date.");
    return;
  }

  // Commit and push
  await exec.exec("git", ["commit", "-m", message]);
  await exec.exec("git", ["push"]);
  core.info("📝 Changes committed and pushed.");
}

async function createPR(
  files: string[],
  message: string,
  targetLangs: string[]
): Promise<void> {
  const branchName = `i18ndrop/update-${Date.now()}`;
  const token = process.env.GITHUB_TOKEN;

  if (!token) {
    core.setFailed("GITHUB_TOKEN is required for PR mode. Add `permissions: contents: write, pull-requests: write` to your workflow.");
    return;
  }

  // Create branch
  await exec.exec("git", ["config", "user.name", "i18nDrop Bot"]);
  await exec.exec("git", ["config", "user.email", "bot@i18ndrop.com"]);
  await exec.exec("git", ["checkout", "-b", branchName]);

  // Stage and commit
  for (const file of files) {
    await exec.exec("git", ["add", file]);
  }

  let hasChanges = false;
  try {
    await exec.exec("git", ["diff", "--cached", "--quiet"]);
  } catch {
    hasChanges = true;
  }

  if (!hasChanges) {
    core.info("No changes — translations are already up to date.");
    return;
  }

  await exec.exec("git", ["commit", "-m", message]);
  await exec.exec("git", ["push", "origin", branchName]);

  // Create PR
  const octokit = github.getOctokit(token);
  const { owner, repo } = github.context.repo;

  const pr = await octokit.rest.pulls.create({
    owner,
    repo,
    title: `chore(i18n): update translations (${targetLangs.join(", ")})`,
    head: branchName,
    base: github.context.ref.replace("refs/heads/", ""),
    body: [
      "## 🌐 Translation Update by i18nDrop",
      "",
      `Updated translations for: **${targetLangs.join(", ")}**`,
      "",
      "### Files",
      ...files.map((f) => `- \`${f}\``),
      "",
      "---",
      "*Automated by [i18nDrop](https://i18ndrop.com)*",
    ].join("\n"),
  });

  core.info(`🔗 Pull Request created: ${pr.data.html_url}`);
}

run();
