// The Jobs list (live) and the Run queued jobs button.
// The list is narrow (the selected job is next to it), so a job is a row of two lines, not a
// table: the task, then the status, model, lead, time and cost. One click opens a job.

const jobsBox = document.getElementById("jobs");
const runMessage = document.getElementById("run-message");

// The filter above the list (the buttons in #job-filters): which jobs show.
const FILTERS = {
  all: () => true,
  needs: job => job.status === "waiting" || job.status === "interrupted",
  running: job => job.status === "running" || job.status === "queued",
  failed: job => job.status === "failed" || job.status === "stopped",
};
const filterBox = document.getElementById("job-filters");
let jobFilter = "all";
let listedJobs = [];  // the last list from the server, so a filter click can draw it again

// One job: the tags, the task, then a line with the status, the model, the lead and the cost.
function jobRow(job) {
  const row = ui.el("button", { type: "button", className: "job-row", title: job.task, onclick: () => openJob(job.id) },
    ui.el("span", { className: "tags" },
      job.question && job.status === "waiting"
        ? ui.el("span", { className: "tag needs-you" }, "question | waits " + age(job.question.at)) : null,
      planPending(job) ? ui.el("span", { className: "tag needs-you" }, "plan | waits " + age(job.plan.at)) : null,
      job.held_for ? ui.el("span", { className: "tag" }, "held") : null,
      reviewTag(job),
      job.routine ? ui.el("span", { className: "tag" }, "routine " + job.routine) : null,
      job.skill ? ui.el("span", { className: "tag" }, job.skill) : null),
    ui.el("span", { className: "task" }, job.task),
    ui.el("span", { className: "job-meta" },
      ui.badge(job.status),
      modelTag(job.model),
      job.effort ? ui.el("span", {}, job.effort) : null,
      job.lead ? ui.el("span", {}, job.lead) : null,
      job.check || job.reference ? ui.el("span", {}, `tries ${job.tries}`) : null,
      ui.el("span", {}, ui.time(job.created_at)),
      ui.el("span", { className: "cost" }, ui.money(job.cost))),
  );
  row.dataset.job = job.id;
  return row;
}

function drawJobList() {
  const shown = listedJobs.filter(FILTERS[jobFilter]);
  ui.show(jobsBox, shown.length ? shown.map(jobRow)
    : ui.el("p", { className: "muted" }, listedJobs.length ? "No job here." : "Nothing yet."));
  filterBox.querySelectorAll("button").forEach(button => {
    button.setAttribute("aria-pressed", String(button.dataset.filter === jobFilter));
  });
  markSelected();
}

filterBox.addEventListener("click", event => {
  const button = event.target.closest("[data-filter]");
  if (!button) return;
  jobFilter = button.dataset.filter;
  drawJobList();
});

function showJobs(jobs) {
  listedJobs = jobs;
  drawJobList();
  if (!selected) return;
  // A redraw would remove the box you type in (and its focus): wait until you leave it.
  if (detailBody.contains(document.activeElement) && document.activeElement.matches("textarea, input")) {
    redrawLater = true;
  } else {
    showDetail(selected);  // the selected job may have changed
  }
}

// The row of the job that is open looks selected.
function markSelected() {
  jobsBox.querySelectorAll(".job-row").forEach(row => {
    row.classList.toggle("selected", row.dataset.job === selected);
  });
}

const runQueued = document.getElementById("run-queued");
runQueued.onclick = () => ui.busy(runQueued, async () => {
  try {
    const result = await ui.api("/api/run", {});
    runMessage.className = "muted";
    runMessage.textContent = `Started ${result.started} queued jobs.`;
  } catch (error) {
    runMessage.className = "error";
    runMessage.textContent = "Not started: " + error.message;
  }
});
