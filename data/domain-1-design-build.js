/* Domain 1 — Application Design and Build (20%) */
(function () {
  window.CKAD_DOMAINS = window.CKAD_DOMAINS || [];

  window.CKAD_DOMAINS.push({
    id: "design-build",
    title: "Application Design and Build",
    weight: 20,
    blurb: "Container images, Jobs/CronJobs, multi-container Pod patterns, and volumes — the building blocks you assemble before anything is deployed.",

    topics: [
      {
        id: "images",
        title: "Define, build and modify container images",
        html: `
          <p>Kubernetes runs container images, but the exam expects you to reason about how those images are built and configured, not just how to run them. Nodes in the exam may use <code class="inline">containerd</code> directly (via <code class="inline">crictl</code>) rather than Docker, so don't assume the <code class="inline">docker</code> CLI is present.</p>
          <h4>Dockerfile essentials</h4>
          <ul>
            <li><code class="inline">FROM</code> sets the base image — prefer small bases (alpine, distroless, slim) to reduce attack surface and pull time.</li>
            <li><code class="inline">CMD</code> vs <code class="inline">ENTRYPOINT</code>: <code class="inline">ENTRYPOINT</code> is the fixed executable; <code class="inline">CMD</code> supplies default arguments that Pod spec <code class="inline">args</code> can override. Pod spec <code class="inline">command</code> overrides <code class="inline">ENTRYPOINT</code>.</li>
            <li>Exec form <code class="inline">["executable", "arg1"]</code> runs without a shell (no signal-handling surprises); shell form <code class="inline">executable arg1</code> runs via <code class="inline">/bin/sh -c</code>.</li>
            <li>Multi-stage builds keep the final image small by discarding build-time dependencies.</li>
          </ul>
          <pre class="code-block">FROM golang:1.22 AS build
WORKDIR /src
COPY . .
RUN go build -o /app

FROM gcr.io/distroless/base-debian12
COPY --from=build /app /app
ENTRYPOINT ["/app"]</pre>
          <h4>Pod-side controls</h4>
          <ul>
            <li><code class="inline">image: repo/name:tag</code> — always pin a tag (or digest) in production; avoid floating <code class="inline">:latest</code>.</li>
            <li><code class="inline">imagePullPolicy</code>: <code class="inline">Always</code>, <code class="inline">IfNotPresent</code> (default when tag isn't <code class="inline">latest</code>), or <code class="inline">Never</code> (local/dev images only).</li>
            <li><code class="inline">command</code> / <code class="inline">args</code> in the container spec override the image's <code class="inline">ENTRYPOINT</code>/<code class="inline">CMD</code>.</li>
            <li>Pulling from a private registry requires a <code class="inline">docker-registry</code> Secret referenced via <code class="inline">imagePullSecrets</code>.</li>
          </ul>
          <pre class="code-block">kubectl create secret docker-registry regcred \\
  --docker-server=myregistry.example.com \\
  --docker-username=user --docker-password=pass \\
  --docker-email=user@example.com</pre>
          <div class="callout">Exam speed tip: <code class="inline">kubectl run mypod --image=nginx --command -- sleep 3600 --dry-run=client -o yaml</code> generates a starting Pod manifest faster than writing YAML from scratch.</div>
        `,
        docs: [
          { label: "Images", url: "https://kubernetes.io/docs/concepts/containers/images/" },
          { label: "Container Environment", url: "https://kubernetes.io/docs/concepts/containers/container-environment/" },
        ],
      },
      {
        id: "jobs-cronjobs",
        title: "Understand Jobs and CronJobs",
        html: `
          <p>A <b>Job</b> runs one or more Pods to completion — useful for batch work, migrations, and one-off tasks. A <b>CronJob</b> creates Jobs on a repeating schedule.</p>
          <h4>Job spec fields that matter</h4>
          <ul>
            <li><code class="inline">spec.template.spec.restartPolicy</code> must be <code class="inline">Never</code> or <code class="inline">OnFailure</code> (not <code class="inline">Always</code>).</li>
            <li><code class="inline">completions</code> — total successful Pod completions needed.</li>
            <li><code class="inline">parallelism</code> — how many Pods can run at once.</li>
            <li><code class="inline">backoffLimit</code> — retries before the Job is marked failed (default 6).</li>
            <li><code class="inline">activeDeadlineSeconds</code> — hard wall-clock timeout for the whole Job.</li>
            <li><code class="inline">ttlSecondsAfterFinished</code> — auto-cleanup of finished Job objects.</li>
          </ul>
          <pre class="code-block">apiVersion: batch/v1
kind: Job
metadata:
  name: report-generate
spec:
  completions: 3
  parallelism: 1
  backoffLimit: 4
  template:
    spec:
      restartPolicy: OnFailure
      containers:
        - name: report
          image: busybox
          command: ["sh", "-c", "echo generating report; sleep 5"]</pre>
          <h4>CronJob spec fields</h4>
          <ul>
            <li><code class="inline">schedule</code> — standard cron syntax (UTC by default; <code class="inline">timeZone</code> field available).</li>
            <li><code class="inline">concurrencyPolicy</code>: <code class="inline">Allow</code> (default), <code class="inline">Forbid</code>, or <code class="inline">Replace</code>.</li>
            <li><code class="inline">successfulJobsHistoryLimit</code> / <code class="inline">failedJobsHistoryLimit</code> — how many old Jobs to keep.</li>
            <li><code class="inline">startingDeadlineSeconds</code> — how late a missed run can still start.</li>
            <li><code class="inline">suspend: true</code> — pause future scheduling without deleting the CronJob.</li>
          </ul>
          <pre class="code-block">kubectl create cronjob report --image=busybox --schedule="*/5 * * * *" \\
  -- sh -c "echo generating report"
kubectl create job manual-run --from=cronjob/report   # trigger one run right now, outside the schedule</pre>
          <div class="callout">A CronJob only ever creates <b>Jobs</b>; a Job only ever creates <b>Pods</b>. Debugging always starts one level down: CronJob → Job → Pod → container logs.</div>
        `,
        docs: [
          { label: "Jobs", url: "https://kubernetes.io/docs/concepts/workloads/controllers/job/" },
          { label: "CronJob", url: "https://kubernetes.io/docs/concepts/workloads/controllers/cron-jobs/" },
        ],
      },
      {
        id: "multi-container",
        title: "Multi-container Pod design patterns",
        html: `
          <p>Containers in the same Pod share the network namespace (same <code class="inline">localhost</code>) and can share volumes, but have separate filesystems and process namespaces by default. Three named patterns show up repeatedly on the exam.</p>
          <h4>Sidecar</h4>
          <p>Runs alongside the main container to extend it — a log shipper reading from a shared <code class="inline">emptyDir</code>, or a service-mesh proxy. Since Kubernetes 1.28, you can define a true <b>native sidecar</b> as an <code class="inline">initContainers</code> entry with <code class="inline">restartPolicy: Always</code>: it starts before the app container, keeps running alongside it, and is the last to be terminated.</p>
          <pre class="code-block">spec:
  initContainers:
    - name: log-shipper
      image: log-shipper:1.0
      restartPolicy: Always   # makes this a native sidecar
      volumeMounts:
        - name: logs
          mountPath: /var/log/app
  containers:
    - name: app
      image: my-app:1.0
      volumeMounts:
        - name: logs
          mountPath: /var/log/app
  volumes:
    - name: logs
      emptyDir: {}</pre>
          <h4>Ambassador</h4>
          <p>A proxy container that sits in front of the main container's outbound (or inbound) traffic, e.g. talking to <code class="inline">localhost:6379</code> which actually proxies to a remote Redis cluster — the app stays unaware of real network topology.</p>
          <h4>Adapter</h4>
          <p>Normalizes the main container's output into a standard format for outside consumers — e.g. rewriting an app's proprietary log format into a common monitoring format before it leaves the Pod.</p>
          <h4>Init containers</h4>
          <p>Run to completion, in order, before any app containers start. Each must exit <code class="inline">0</code> before the next runs. Common uses: wait for a dependency, run a schema migration, or clone a git repo into a shared volume.</p>
          <pre class="code-block">spec:
  initContainers:
    - name: wait-for-db
      image: busybox
      command: ["sh", "-c", "until nc -z db 5432; do sleep 2; done"]
  containers:
    - name: app
      image: my-app:1.0</pre>
        `,
        docs: [
          { label: "Init Containers", url: "https://kubernetes.io/docs/concepts/workloads/pods/init-containers/" },
          { label: "Sidecar Containers", url: "https://kubernetes.io/docs/concepts/workloads/pods/sidecar-containers/" },
        ],
      },
      {
        id: "volumes",
        title: "Utilize persistent and ephemeral volumes",
        html: `
          <p>A <b>Volume</b> is directory storage attached to a Pod. Its lifetime and backing storage depend on the volume type.</p>
          <h4>Ephemeral volumes</h4>
          <ul>
            <li><code class="inline">emptyDir</code> — created empty when the Pod is assigned to a node, deleted when the Pod is removed. Great for scratch space or sharing files between containers in one Pod. <code class="inline">medium: Memory</code> backs it with tmpfs (RAM).</li>
            <li><code class="inline">configMap</code> / <code class="inline">secret</code> volumes — mount config/credential data as files, read-only by default.</li>
            <li><code class="inline">downwardAPI</code> — expose Pod/container metadata (labels, resource limits) as files.</li>
          </ul>
          <h4>Persistent storage</h4>
          <p>A <b>PersistentVolume (PV)</b> is a cluster-wide storage resource (provisioned statically by an admin, or dynamically via a <b>StorageClass</b>). A <b>PersistentVolumeClaim (PVC)</b> is a namespaced request for storage that binds to a matching PV. A Pod references the PVC, never the PV directly.</p>
          <pre class="code-block">apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: data-pvc
spec:
  accessModes: ["ReadWriteOnce"]
  storageClassName: standard
  resources:
    requests:
      storage: 1Gi
---
apiVersion: v1
kind: Pod
metadata:
  name: db
spec:
  containers:
    - name: db
      image: postgres
      volumeMounts:
        - name: data
          mountPath: /var/lib/postgresql/data
  volumes:
    - name: data
      persistentVolumeClaim:
        claimName: data-pvc</pre>
          <h4>Access modes</h4>
          <ul>
            <li><code class="inline">ReadWriteOnce (RWO)</code> — read/write by a single node.</li>
            <li><code class="inline">ReadOnlyMany (ROX)</code> — read-only by many nodes.</li>
            <li><code class="inline">ReadWriteMany (RWX)</code> — read/write by many nodes (needs a storage backend that supports it, e.g. NFS).</li>
            <li><code class="inline">ReadWriteOncePod (RWOP)</code> — read/write by a single Pod (stronger guarantee than RWO).</li>
          </ul>
          <p>Reclaim policy on the PV decides what happens after the PVC is deleted: <code class="inline">Retain</code> (keep data, manual cleanup), <code class="inline">Delete</code> (storage backend deletes it), <code class="inline">Recycle</code> (deprecated).</p>
        `,
        docs: [
          { label: "Volumes", url: "https://kubernetes.io/docs/concepts/storage/volumes/" },
          { label: "Persistent Volumes", url: "https://kubernetes.io/docs/concepts/storage/persistent-volumes/" },
        ],
      },
    ],

    quiz: [
      {
        q: "In a Dockerfile, which instruction is overridden by a Pod's `command` field?",
        options: ["FROM", "ENTRYPOINT", "COPY", "EXPOSE"],
        answer: 1,
        explain: "Pod spec `command` overrides the image's ENTRYPOINT; Pod spec `args` overrides CMD.",
      },
      {
        q: "What `restartPolicy` values are valid for a Job's Pod template?",
        options: ["Always, Never", "Never, OnFailure", "Always, OnFailure, Never", "OnFailure only"],
        answer: 1,
        explain: "Job Pods must use Never or OnFailure — Always would keep the Pod running forever, which contradicts run-to-completion semantics.",
      },
      {
        q: "A CronJob's `concurrencyPolicy` is set to `Forbid`. What happens if the previous Job hasn't finished when the next schedule fires?",
        options: [
          "The new Job runs anyway, in parallel",
          "The new run is skipped",
          "The old Job is killed and replaced",
          "The CronJob is suspended automatically",
        ],
        answer: 1,
        explain: "Forbid skips the new run entirely if the previous one is still active. Replace would kill the old one instead; Allow (default) runs both concurrently.",
      },
      {
        q: "Which multi-container pattern best describes a container that rewrites a legacy app's log format into JSON before a log-collector reads it?",
        options: ["Sidecar", "Ambassador", "Adapter", "Init container"],
        answer: 2,
        explain: "The adapter pattern normalizes/transforms a container's output for external consumers.",
      },
      {
        q: "Since Kubernetes 1.28, how do you define a native sidecar container?",
        options: [
          "Add it under `containers` with `lifecycle.preStop`",
          "Add it under `initContainers` with `restartPolicy: Always`",
          "Set `spec.sidecars` explicitly",
          "Use a second Pod with `shareProcessNamespace: true`",
        ],
        answer: 1,
        explain: "An initContainers entry with restartPolicy: Always starts before the main containers and keeps running — that's the native sidecar mechanism.",
      },
      {
        q: "Which volume type is deleted permanently when its Pod is removed from a node?",
        options: ["persistentVolumeClaim", "emptyDir", "hostPath", "configMap"],
        answer: 1,
        explain: "emptyDir is created when the Pod starts on a node and is deleted for good when the Pod is removed from that node.",
      },
      {
        q: "A PVC requests `ReadWriteMany`, but the only available StorageClass provisions block storage that only supports `ReadWriteOnce`. What happens?",
        options: [
          "The PVC binds anyway and Kubernetes enforces RWO at runtime",
          "The PVC stays Pending — no matching PV/StorageClass can satisfy it",
          "Kubernetes automatically converts it to two RWO volumes",
          "The Pod starts but writes fail silently",
        ],
        answer: 1,
        explain: "Access modes are part of the matching criteria between PVC and PV/StorageClass; an unsatisfiable request leaves the PVC Pending.",
      },
      {
        q: "What is the fastest way to scaffold a starting Pod YAML for a Pod running `sleep 3600` on `busybox`?",
        options: [
          "Write the YAML from memory",
          "kubectl explain pod --recursive",
          "kubectl run mypod --image=busybox --command -- sleep 3600 --dry-run=client -o yaml",
          "kubectl get pod -o yaml > template.yaml",
        ],
        answer: 2,
        explain: "`--dry-run=client -o yaml` renders the manifest client-side without creating anything — a fast starting point to edit further.",
      },
      {
        q: "Which field controls how long a Job is allowed to keep retrying failed Pods before being marked Failed overall?",
        options: ["activeDeadlineSeconds", "backoffLimit", "ttlSecondsAfterFinished", "parallelism"],
        answer: 1,
        explain: "backoffLimit caps retry attempts (default 6). activeDeadlineSeconds is a wall-clock timeout regardless of retries.",
      },
      {
        q: "Which flag injects a one-off environment variable directly on `kubectl run`, without creating a ConfigMap?",
        options: ["--var=KEY=VALUE", "--env=KEY=VALUE", "--set=KEY=VALUE", "--envFrom=KEY=VALUE"],
        answer: 1,
        explain: "`kubectl run nginx --image=nginx --env=var1=val1` sets the env var straight on the Pod spec — handy for quick throwaway Pods.",
      },
      {
        q: "You need a Job to reach exactly 5 total successful completions, with no more than 2 Pods running at once. Which two fields do you set?",
        options: ["replicas and parallelism", "completions and parallelism", "completions and maxUnavailable", "parallelism and backoffLimit"],
        answer: 1,
        explain: "`completions: 5` sets the total successful runs needed; `parallelism: 2` caps how many Pods run concurrently while getting there. Jobs don't have `replicas` or `maxUnavailable`.",
      },
      {
        q: "A CronJob named `report` already exists. What does `kubectl create job manual-run --from=cronjob/report` do?",
        options: [
          "Edits the CronJob's schedule to run immediately",
          "Triggers a one-off Job right now, using the CronJob's Pod template, without waiting for the schedule",
          "Deletes the CronJob and replaces it with a plain Job",
          "Lists the Jobs the CronJob has created so far",
        ],
        answer: 1,
        explain: "`--from=cronjob/<name>` copies that CronJob's Pod template into a brand-new, immediately-running Job — the standard way to test a CronJob's logic on demand.",
      },
      {
        q: "A Pod has three containers, none named the same. Which flag do `kubectl logs` and `kubectl exec` both require to target just one of them?",
        options: ["--container-name", "-c <container>", "--target", "-p"],
        answer: 1,
        explain: "`-c <container>` (or `--container`) picks which container's logs/shell you get. Omit it on a multi-container Pod and kubectl either errors or picks the first container, depending on the command.",
      },
      {
        q: "Which command shows CPU/memory usage broken down per-container inside a multi-container Pod, instead of one combined total?",
        options: ["kubectl top pod <name>", "kubectl top pod <name> --containers", "kubectl describe pod <name>", "kubectl get pod <name> -o wide"],
        answer: 1,
        explain: "Plain `kubectl top pod` reports one aggregated figure per Pod; adding `--containers` breaks it down per container — useful for spotting which container in a sidecar setup is actually using the resources.",
      },
    ],

    exercises: [
      {
        id: "job-create",
        type: "command",
        title: "Create a Job imperatively",
        scenario: "You need a one-off Job named `hasher` that runs the `busybox` image and executes `sha256sum /etc/hostname`.",
        task: "Type the imperative kubectl command to create this Job (no YAML file).",
        placeholder: "kubectl create job ...",
        accept: [
          "^kubectl\\s+create\\s+job\\s+hasher\\s+--image=busybox\\s+--\\s+sha256sum\\s+/etc/hostname$",
        ],
        hint: "Structure: `kubectl create job <name> --image=<image> -- <command and args>`. Everything after `--` is passed as the container command.",
        solution: "kubectl create job hasher --image=busybox -- sha256sum /etc/hostname",
      },
      {
        id: "pattern-id",
        type: "mc",
        title: "Identify the pattern",
        scenario: "A Pod has two containers: `app` (writes access logs to a shared emptyDir volume) and `shipper` (tails that same volume and forwards entries to a remote log aggregator). Both run for the Pod's entire lifetime.",
        task: "Which multi-container pattern is this?",
        options: ["Ambassador", "Sidecar", "Adapter", "Init container"],
        answer: 1,
        explain: "A long-running helper container that extends the main container's behavior via a shared volume is the sidecar pattern.",
      },
      {
        id: "cronjob-create",
        type: "command",
        title: "Create a CronJob imperatively",
        scenario: "You need a CronJob named `cleanup` using image `busybox` that runs every hour on the hour, executing `echo cleaning up`.",
        task: "Type the imperative kubectl command to create this CronJob.",
        placeholder: "kubectl create cronjob ...",
        accept: [
          "^kubectl\\s+create\\s+cronjob\\s+cleanup\\s+--image=busybox\\s+--schedule=[\"']?0 \\* \\* \\* \\*[\"']?\\s+--\\s+echo\\s+cleaning\\s+up$",
        ],
        hint: "`--schedule` takes standard 5-field cron syntax — \"0 * * * *\" means the top of every hour. Quote it if your shell needs it.",
        solution: 'kubectl create cronjob cleanup --image=busybox --schedule="0 * * * *" -- echo cleaning up',
      },
      {
        id: "volume-fix",
        type: "mc",
        title: "Spot the storage mistake",
        scenario: "A teammate's Pod spec mounts a PVC named `reports-pvc` for a container that only needs a scratch directory to sort intermediate files during processing — the data is thrown away once the Pod finishes and doesn't need to survive restarts.",
        task: "What's the more appropriate volume choice here?",
        options: [
          "Keep the PVC — persistence is always safer",
          "Use an emptyDir volume instead",
          "Use a hostPath volume instead",
          "Use a ConfigMap volume instead",
        ],
        answer: 1,
        explain: "Scratch space that only needs to live as long as the Pod is the textbook use case for emptyDir — no PV/PVC provisioning overhead, no leftover storage to clean up.",
      },
      {
        id: "env-var-inject",
        type: "command",
        title: "Inject an env var imperatively",
        scenario: "You need a quick throwaway Pod named `nginx` (image `nginx`) with an environment variable `var1=val1` — no ConfigMap, no YAML file.",
        task: "Type the imperative kubectl command to create this Pod with that env var set.",
        placeholder: "kubectl run nginx ...",
        matchMode: "all",
        accept: ["kubectl\\s+run\\s+nginx", "--image=nginx", "--env=var1=val1"],
        hint: "`--env=KEY=VALUE` on `kubectl run` sets the variable directly on the container spec being generated.",
        solution: "kubectl run nginx --image=nginx --restart=Never --env=var1=val1",
      },
      {
        id: "job-completions-yaml",
        type: "command",
        rows: 10,
        title: "Author a Job's completion/parallelism fields",
        scenario: "A Job named `busybox` (image `busybox`, command `sh -c 'echo hello;sleep 30;echo world'`) must reach 5 total successful completions, running at most 2 Pods at a time, and must OnFailure-restart individual Pods rather than replace the whole Job.",
        task: "Paste the `spec:` block (YAML) with the fields that express completions, parallelism, and restart behavior.",
        placeholder: "spec:\n  completions: ...\n  parallelism: ...\n  template:\n    spec:\n      restartPolicy: ...",
        matchMode: "all",
        accept: ["completions:\\s*5", "parallelism:\\s*2", "restartPolicy:\\s*(Never|OnFailure)"],
        hint: "Job-level fields `completions` and `parallelism` sit directly under `spec:`; `restartPolicy` belongs to the Pod template under `spec.template.spec`.",
        solution:
          "apiVersion: batch/v1\nkind: Job\nmetadata:\n  name: busybox\nspec:\n  completions: 5\n  parallelism: 2\n  template:\n    spec:\n      containers:\n        - name: busybox\n          image: busybox\n          args: [\"/bin/sh\", \"-c\", \"echo hello;sleep 30;echo world\"]\n      restartPolicy: OnFailure",
      },
      {
        id: "job-from-cronjob",
        type: "command",
        title: "Trigger a CronJob run on demand",
        scenario: "CronJob `sample-cron-job` exists and is scheduled for later, but you want to test its logic right now without waiting.",
        task: "Type the kubectl command that creates a one-off Job named `sample-job` from this CronJob's template.",
        placeholder: "kubectl create job ...",
        accept: [
          "^kubectl\\s+create\\s+job\\s+--from=cronjob/sample-cron-job\\s+sample-job$",
          "^kubectl\\s+create\\s+job\\s+sample-job\\s+--from=cronjob/sample-cron-job$",
        ],
        hint: "`kubectl create job <new-job-name> --from=cronjob/<cronjob-name>` — order of the name and --from flag can go either way.",
        solution: "kubectl create job sample-job --from=cronjob/sample-cron-job",
      },
      {
        id: "hostpath-node-gotcha",
        type: "mc",
        title: "Debug a volume that 'loses' its file",
        scenario: "Two identical Pods, `busybox` and `busybox2`, both mount a `hostPath` volume at `/etc/foo`. `busybox` writes a file to that path, but when `busybox2` looks for it, it's not there — even though both Pods mount the 'same' path.",
        task: "What's the most likely explanation, and the real fix?",
        options: [
          "The file needs a manual `sync` command — add one to the container's entrypoint",
          "The two Pods landed on different nodes — hostPath is local to each node's disk, not shared storage; use a network-backed volume (e.g. NFS) or a PVC with ReadWriteMany instead",
          "hostPath volumes are read-only after the first write",
          "emptyDir would have worked here instead",
        ],
        answer: 1,
        explain: "hostPath always refers to a path on whichever node the Pod happens to land on. Unless both Pods are scheduled to the exact same node, they're looking at two physically different directories. emptyDir would be even more isolated (per-Pod, not just per-node) — the real fix is a genuinely shared, network-backed volume.",
      },
      {
        id: "container-specific-logs",
        type: "command",
        title: "Target one container's logs in a multi-container Pod",
        scenario: "Pod `busybox` has three containers: `busybox1`, `busybox2`, and `busybox3`, each running a different command. You only care about what `busybox2` printed.",
        task: "Type the kubectl command to view logs from just that one container.",
        placeholder: "kubectl logs ...",
        accept: ["^kubectl\\s+logs\\s+busybox\\s+-c\\s+busybox2$"],
        hint: "`kubectl logs <pod> -c <container>` — without `-c`, a multi-container Pod's `logs` command fails and asks you to specify one.",
        solution: "kubectl logs busybox -c busybox2",
      },
      {
        id: "sidecar-tail-command",
        type: "mc",
        title: "Complete the logging sidecar",
        scenario: "The main container in a Pod writes application events to a file at `/var/log/app.log` on a volume shared with a sidecar container named `logger`. You want `kubectl logs -c logger` to show new log lines as they're written, in real time.",
        task: "Which command should the `logger` container run?",
        options: ["cat /var/log/app.log", "tail -f /var/log/app.log", "sleep 3600", "head /var/log/app.log"],
        answer: 1,
        explain: "`tail -f` keeps streaming new lines appended to the file to stdout, which is exactly what `kubectl logs` reads from — `cat`/`head` would print once and exit, and the sidecar container would exist but never show new output.",
      },
    ],
  });
})();
