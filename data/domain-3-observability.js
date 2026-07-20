/* Domain 3 — Application Observability and Maintenance (15%) */
(function () {
  window.CKAD_DOMAINS = window.CKAD_DOMAINS || [];

  window.CKAD_DOMAINS.push({
    id: "observability",
    title: "Application Observability and Maintenance",
    weight: 15,
    blurb: "API deprecations, probes, kubectl monitoring tools, logs, and the systematic process of debugging broken workloads.",

    topics: [
      {
        id: "api-deprecations",
        title: "Understand API deprecations",
        html: `
          <p>Kubernetes APIs move through stages: <code class="inline">alpha</code> → <code class="inline">beta</code> → <code class="inline">stable (GA)</code>. Deprecated API versions are eventually removed, so manifests written against an old <code class="inline">apiVersion</code> can suddenly stop working after a cluster upgrade.</p>
          <ul>
            <li>The API deprecation policy guarantees GA (<code class="inline">v1</code>) APIs are supported for a long time, but old <b>beta</b> APIs can be removed within a few releases of being deprecated.</li>
            <li>Classic example: <code class="inline">extensions/v1beta1</code> and <code class="inline">apps/v1beta1</code>/<code class="inline">v1beta2</code> Deployments/Ingress were removed in v1.16 / v1.22 in favor of <code class="inline">apps/v1</code> and <code class="inline">networking.k8s.io/v1</code>.</li>
            <li><code class="inline">kubectl convert</code> (plugin) helps migrate manifests between API versions.</li>
            <li><code class="inline">kubectl api-resources</code> and <code class="inline">kubectl api-versions</code> show what the current cluster actually supports — always verify against the live cluster, not memory.</li>
          </ul>
          <pre class="code-block">kubectl api-versions | grep apps
kubectl explain deployment.spec --api-version=apps/v1</pre>
          <div class="callout">On the exam, if a manifest fails with <code class="inline">no matches for kind ... in version ...</code>, the fix is almost always to correct <code class="inline">apiVersion</code> to what <code class="inline">kubectl api-resources</code> reports for that Kind.</div>
        `,
        docs: [
          { label: "API Deprecation Policy", url: "https://kubernetes.io/docs/reference/using-api/deprecation-policy/" },
          { label: "Kubernetes API Overview", url: "https://kubernetes.io/docs/concepts/overview/kubernetes-api/" },
        ],
      },
      {
        id: "probes",
        title: "Implement probes and health checks",
        html: `
          <p>Probes let the kubelet ask a container whether it's alive and ready, instead of assuming a running process means a healthy service.</p>
          <ul>
            <li><b>livenessProbe</b> — if it fails, the kubelet <b>restarts</b> the container. Use for detecting deadlocks/hangs.</li>
            <li><b>readinessProbe</b> — if it fails, the Pod is removed from Service Endpoints (no restart) — traffic simply stops being routed to it. Use for "temporarily can't serve traffic".</li>
            <li><b>startupProbe</b> — disables liveness/readiness checks until it succeeds; protects slow-starting containers from being killed prematurely by an impatient liveness probe.</li>
          </ul>
          <p>Each probe supports four mechanisms: <code class="inline">httpGet</code>, <code class="inline">tcpSocket</code>, <code class="inline">exec</code>, and (stable since v1.27) <code class="inline">grpc</code> for services that speak the gRPC health-checking protocol.</p>
          <pre class="code-block">livenessProbe:
  httpGet:
    path: /healthz
    port: 8080
  initialDelaySeconds: 15
  periodSeconds: 10
  failureThreshold: 3
readinessProbe:
  tcpSocket:
    port: 8080
  periodSeconds: 5
startupProbe:
  httpGet:
    path: /startupz
    port: 8080
  failureThreshold: 30
  periodSeconds: 10</pre>
          <ul>
            <li><code class="inline">initialDelaySeconds</code> — wait before the first probe.</li>
            <li><code class="inline">periodSeconds</code> — how often to probe.</li>
            <li><code class="inline">timeoutSeconds</code> — how long to wait for a response.</li>
            <li><code class="inline">successThreshold</code> / <code class="inline">failureThreshold</code> — consecutive results needed to flip state.</li>
          </ul>
          <div class="callout warn">A common exam trap: a working app fails its liveness probe because the probe path/port is wrong, causing endless restarts — always check <code class="inline">kubectl describe pod</code> events for probe failures before assuming the app itself is broken.</div>
        `,
        docs: [
          { label: "Configure Liveness, Readiness, Startup Probes", url: "https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/" },
        ],
      },
      {
        id: "cli-monitoring",
        title: "Built-in CLI tools to monitor applications",
        html: `
          <p>Most CKAD debugging happens with a handful of kubectl commands. Fluency here is worth more than memorizing YAML.</p>
          <pre class="code-block">kubectl get pods -o wide
kubectl top nodes
kubectl top pods                       # requires metrics-server
kubectl describe pod mypod             # events, probe failures, resource state
kubectl get events --sort-by=.lastTimestamp
kubectl get pods --field-selector=status.phase=Running
kubectl get pods --show-labels
kubectl get pod mypod -o jsonpath='{.status.podIP}'
watch kubectl get pods</pre>
          <ul>
            <li><code class="inline">kubectl top</code> needs the <b>metrics-server</b> add-on installed — it's not part of the core control plane.</li>
            <li><code class="inline">kubectl describe</code> is usually the first stop for any "why isn't this working" question — it shows the Events list at the bottom.</li>
            <li><code class="inline">kubectl get events</code> cluster-wide (or <code class="inline">-n &lt;namespace&gt;</code>) surfaces scheduling failures, image pull errors, and probe failures outside any single resource's describe output.</li>
          </ul>
          <div class="callout">Custom columns and JSONPath are exam-speed tools: <code class="inline">kubectl get pods -o custom-columns=NAME:.metadata.name,IMAGE:.spec.containers[0].image</code>.</div>
        `,
        docs: [
          { label: "Monitor Node Health", url: "https://kubernetes.io/docs/tasks/debug/debug-cluster/monitor-node-health/" },
          { label: "kubectl Cheat Sheet", url: "https://kubernetes.io/docs/reference/kubectl/cheatsheet/" },
        ],
      },
      {
        id: "logs",
        title: "Utilize container logs",
        html: `
          <p>Kubernetes doesn't aggregate logs for you by default — <code class="inline">kubectl logs</code> reads directly from a container's stdout/stderr as captured by the container runtime on that node.</p>
          <pre class="code-block">kubectl logs mypod
kubectl logs mypod -c sidecar             # multi-container pod: name the container
kubectl logs mypod --previous             # logs from the last crashed instance
kubectl logs -f mypod                     # stream/follow
kubectl logs mypod --since=10m
kubectl logs mypod --tail=50
kubectl logs -l app=web --all-containers=true   # by label, across pods
kubectl logs deployment/web                     # picks one pod from the deployment</pre>
          <ul>
            <li><code class="inline">--previous</code> is essential for a container stuck in <code class="inline">CrashLoopBackOff</code> — the current instance's logs may be empty/fresh, but the previous crashed instance has the real error.</li>
            <li>For genuinely centralized/searchable logs across restarts and node loss, real clusters ship logs to something like EFK/Loki — kubectl logs alone won't survive a Pod being rescheduled to a different node or fully evicted.</li>
          </ul>
          <div class="callout">If a container never started at all (e.g. ImagePullBackOff), <code class="inline">kubectl logs</code> returns nothing useful — check <code class="inline">kubectl describe pod</code> events instead.</div>
        `,
        docs: [
          { label: "Logging Architecture", url: "https://kubernetes.io/docs/concepts/cluster-administration/logging/" },
        ],
      },
      {
        id: "debugging",
        title: "Debugging in Kubernetes",
        html: `
          <p>A repeatable debugging funnel: <b>Pod status → describe events → logs → exec inside → ephemeral debug container.</b></p>
          <pre class="code-block">kubectl get pods                      # Pending / CrashLoopBackOff / ImagePullBackOff / Error?
kubectl describe pod mypod             # scheduling failures, probe failures, image errors
kubectl logs mypod --previous
kubectl exec -it mypod -- sh           # poke around inside a running container
kubectl exec -it mypod -c app -- env   # check env vars actually injected
kubectl debug mypod -it --image=busybox --target=app   # ephemeral debug container, shares process namespace
kubectl debug node/mynode -it --image=busybox          # debug a node itself</pre>
          <h4>Common failure states and their usual cause</h4>
          <ul>
            <li><b>Pending</b> — unschedulable: insufficient resources, unmatched nodeSelector/affinity, no PVC binding.</li>
            <li><b>ImagePullBackOff / ErrImagePull</b> — wrong image name/tag, missing/incorrect <code class="inline">imagePullSecrets</code>, private registry auth.</li>
            <li><b>CrashLoopBackOff</b> — the container starts then exits (check <code class="inline">--previous</code> logs, exit code in <code class="inline">describe</code>, and the app's actual entrypoint command).</li>
            <li><b>Running but 0/1 Ready</b> — readiness probe failing; the process is up but not passing its health check.</li>
            <li><b>OOMKilled</b> — container exceeded its memory <code class="inline">limit</code>; check <code class="inline">describe</code> for <code class="inline">Reason: OOMKilled</code>, raise the limit or fix a leak.</li>
          </ul>
          <p><code class="inline">kubectl debug</code> attaches an ephemeral container to a running Pod (useful when the app image has no shell, e.g. distroless) or launches a copy of the Pod with a different image/command for inspection.</p>
        `,
        docs: [
          { label: "Debug Running Pods", url: "https://kubernetes.io/docs/tasks/debug/debug-application/debug-running-pod/" },
          { label: "Debug with Ephemeral Debug Containers", url: "https://kubernetes.io/docs/tasks/debug/debug-application/debug-running-pod/#ephemeral-container" },
        ],
      },
    ],

    quiz: [
      {
        q: "A Deployment manifest fails with `no matches for kind \"Deployment\" in version \"extensions/v1beta1\"`. What's the fix?",
        options: [
          "Rename the Deployment",
          "Change apiVersion to apps/v1",
          "Add a namespace field",
          "Switch to a StatefulSet",
        ],
        answer: 1,
        explain: "extensions/v1beta1 for Deployment was removed long ago; apps/v1 is the current stable API group/version.",
      },
      {
        q: "Which probe removes a Pod from Service Endpoints (without restarting it) when it fails?",
        options: ["livenessProbe", "readinessProbe", "startupProbe", "All three"],
        answer: 1,
        explain: "readinessProbe failures pull the Pod out of load-balancing rotation; the container itself is left running.",
      },
      {
        q: "Why use a startupProbe alongside a livenessProbe on a slow-starting Java app?",
        options: [
          "startupProbe replaces the need for a livenessProbe entirely",
          "It delays liveness/readiness checks until the slow startup finishes, preventing premature restarts",
          "It makes the container start faster",
          "It disables readinessProbe permanently",
        ],
        answer: 1,
        explain: "Until the startupProbe succeeds, liveness/readiness checks are suppressed — so a slow boot isn't mistaken for a hang and killed.",
      },
      {
        q: "`kubectl top pods` returns an error about metrics not being available. What's missing?",
        options: ["The pods need a readinessProbe", "The metrics-server add-on isn't installed", "The pods need more CPU limits", "kubectl needs sudo"],
        answer: 1,
        explain: "kubectl top relies on the metrics-server aggregating resource usage — it's an optional add-on, not part of the core control plane.",
      },
      {
        q: "A Pod is in CrashLoopBackOff and `kubectl logs mypod` shows nothing useful (empty, just started). What should you try next?",
        options: [
          "kubectl logs mypod --previous",
          "kubectl delete pod mypod",
          "kubectl scale deployment --replicas=0",
          "kubectl edit pod mypod",
        ],
        answer: 0,
        explain: "--previous fetches logs from the last terminated instance of the container — usually where the real crash reason lives.",
      },
      {
        q: "A container image is distroless and has no shell, so `kubectl exec -it mypod -- sh` fails. How can you still poke around inside it?",
        options: [
          "It's impossible without rebuilding the image",
          "kubectl debug mypod -it --image=busybox --target=<container> to attach an ephemeral debug container",
          "kubectl cp a shell binary into the container",
          "kubectl port-forward into the container",
        ],
        answer: 1,
        explain: "kubectl debug can attach an ephemeral container (with its own image, e.g. busybox) that shares the target container's process namespace for inspection.",
      },
      {
        q: "A Pod shows `0/1 Ready` but `kubectl get pods` doesn't show CrashLoopBackOff — the container is genuinely running. What's the most likely cause?",
        options: ["ImagePullBackOff", "A failing readinessProbe", "The node is out of disk", "The namespace doesn't exist"],
        answer: 1,
        explain: "Running-but-not-Ready almost always means the readiness probe is failing while the process itself stays up.",
      },
      {
        q: "`kubectl describe pod mypod` shows `Reason: OOMKilled` in the last state. What's the direct cause?",
        options: [
          "The node ran out of disk space",
          "The container exceeded its memory limit and was killed by the kernel cgroup OOM killer",
          "The liveness probe failed too many times",
          "The image pull timed out",
        ],
        answer: 1,
        explain: "OOMKilled means the container's memory usage crossed its configured limit; the kernel's cgroup OOM killer terminated it.",
      },
      {
        q: "Which set of mechanisms can a liveness/readiness/startup probe use to check container health?",
        options: [
          "httpGet and tcpSocket only",
          "httpGet, tcpSocket, and exec",
          "httpGet, tcpSocket, exec, and grpc",
          "Only exec — HTTP checks require a sidecar",
        ],
        answer: 2,
        explain: "Since Kubernetes v1.27, `grpc` joined httpGet/tcpSocket/exec as a stable probe mechanism, letting services that implement the gRPC health-checking protocol be probed natively.",
      },
      {
        q: "A Pod is stuck terminating and won't go away even after `kubectl delete pod`. Which flags force immediate removal without waiting for graceful shutdown?",
        options: ["--now", "--force --grace-period=0", "--immediate", "--wait=false"],
        answer: 1,
        explain: "`kubectl delete pod <name> --force --grace-period=0` skips the graceful termination wait entirely — useful when a Pod is wedged, but it means the container doesn't get a clean shutdown.",
      },
      {
        q: "Searching `kubectl describe pod` events, which exact phrase confirms a container was killed by its *liveness* probe rather than pulled out of rotation by readiness?",
        options: ["\"Readiness probe failed\"", "\"Liveness probe failed\"", "\"BackOff\"", "\"FailedScheduling\""],
        answer: 1,
        explain: "The event message text differs by probe type — \"Liveness probe failed\" precedes a container restart; \"Readiness probe failed\" only affects Service Endpoints, with no restart.",
      },
      {
        q: "Under exam time pressure you forget the exact nested field names under a container's probes. Which command shows them straight from the terminal, no browser needed?",
        options: ["kubectl describe pod --help", "kubectl explain pod.spec.containers.livenessProbe", "kubectl get pod -o jsonpath='{.spec}'", "kubectl api-resources"],
        answer: 1,
        explain: "`kubectl explain <type>.<path>` walks the live OpenAPI schema of the connected cluster — it'll show every field under livenessProbe (httpGet, exec, tcpSocket, grpc, initialDelaySeconds, ...) with descriptions.",
      },
      {
        q: "A Pod has three containers. `kubectl top pod mypod` reports one combined CPU/memory number. How do you see usage broken out per container instead?",
        options: ["kubectl top pod mypod --containers", "kubectl describe pod mypod", "kubectl top pod mypod -A", "kubectl get pod mypod -o wide"],
        answer: 0,
        explain: "The `--containers` flag on `kubectl top pod` splits the reported usage out per container instead of reporting one Pod-wide total — handy for spotting which container in a sidecar setup is the actual resource hog.",
      },
    ],

    exercises: [
      {
        id: "add-probes",
        type: "mc",
        title: "Pick the right probe type",
        scenario: "An app takes up to 90 seconds to warm its cache on boot before it can serve any request. Once warmed, it responds quickly, but a temporary downstream outage can occasionally make it return 500s for a minute at a time without the process crashing.",
        task: "Which combination best fits: protect the slow boot, AND stop routing traffic during the temporary 500s without restarting the process?",
        options: [
          "livenessProbe only",
          "readinessProbe only",
          "startupProbe (to cover the 90s boot) + readinessProbe (to pull it out of rotation during the 500s)",
          "readinessProbe (for boot) + livenessProbe (for the 500s)",
        ],
        answer: 2,
        explain: "startupProbe protects the slow first boot from being killed by liveness; readinessProbe is the correct tool for temporarily removing a healthy-but-degraded Pod from Service routing without restarting it.",
      },
      {
        id: "previous-logs",
        type: "command",
        title: "Get logs from a crashed container",
        scenario: "Pod `worker` is stuck in CrashLoopBackOff. The current attempt's logs are empty because it just restarted a few seconds ago.",
        task: "Type the kubectl command to view logs from the previous (crashed) instance of container `worker`.",
        placeholder: "kubectl logs ...",
        accept: ["^kubectl\\s+logs\\s+worker\\s+--previous$", "^kubectl\\s+logs\\s+--previous\\s+worker$"],
        hint: "The `--previous` (or `-p`) flag fetches logs from the last terminated container instance instead of the current one.",
        solution: "kubectl logs worker --previous",
      },
      {
        id: "events-sort",
        type: "command",
        title: "Find the most recent cluster events",
        scenario: "Several Pods across the `payments` namespace are misbehaving and you want a chronological view of everything that's happened recently — scheduling failures, probe failures, image errors.",
        task: "Type the kubectl command to list events in the `payments` namespace sorted by most recent timestamp.",
        placeholder: "kubectl get events ...",
        accept: [
          "^kubectl\\s+get\\s+events\\s+-n\\s+payments\\s+--sort-by=\\.?lastTimestamp$",
          "^kubectl\\s+get\\s+events\\s+--namespace(=|\\s+)payments\\s+--sort-by=\\.?lastTimestamp$",
          "^kubectl\\s+-n\\s+payments\\s+get\\s+events\\s+--sort-by=\\.?lastTimestamp$",
        ],
        hint: "`--sort-by=.lastTimestamp` on `kubectl get events` orders chronologically; scope the namespace with `-n payments`.",
        solution: "kubectl get events -n payments --sort-by=.lastTimestamp",
      },
      {
        id: "debug-state",
        type: "mc",
        title: "Diagnose the failure state",
        scenario: "`kubectl get pods` shows a Pod stuck in `Pending` for several minutes. `kubectl describe pod` events include: `0/3 nodes are available: 3 Insufficient cpu.`",
        task: "What is the correct next step?",
        options: [
          "Restart the kubelet on every node",
          "Lower the Pod's CPU requests, or add capacity/scale the node pool",
          "Delete and recreate the Pod with the same spec",
          "Add a livenessProbe to the Pod",
        ],
        answer: 1,
        explain: "'Insufficient cpu' during scheduling means no node has enough allocatable CPU to satisfy the Pod's requests — fix by lowering requests or adding node capacity, not by retrying or probing.",
      },
      {
        id: "exec-liveness-yaml",
        type: "command",
        rows: 8,
        title: "Author an exec liveness probe",
        scenario: "Container `nginx` should be considered alive only as long as running `ls` inside it succeeds. The first check should happen 5 seconds after the container starts, and then every 5 seconds after that.",
        task: "Paste the `livenessProbe:` YAML block that expresses this.",
        placeholder: "livenessProbe:\n  exec:\n    command: [...]\n  initialDelaySeconds: ...\n  periodSeconds: ...",
        matchMode: "all",
        accept: ["livenessProbe", "exec", "-\\s*ls", "initialDelaySeconds:\\s*5", "periodSeconds:\\s*5"],
        hint: "`exec.command` is a list of argv items — `ls` alone (no shell) is enough since a nonzero exit fails the probe.",
        solution: "livenessProbe:\n  exec:\n    command:\n      - ls\n  initialDelaySeconds: 5\n  periodSeconds: 5",
      },
      {
        id: "readiness-http-pick",
        type: "mc",
        title: "Pick the correct readiness probe",
        scenario: "An nginx Pod exposes container port 80. It should be marked ready only once an HTTP GET to path `/` on port 80 succeeds.",
        task: "Which probe configuration is correct?",
        options: [
          "readinessProbe.tcpSocket.port: 80",
          "readinessProbe.httpGet: { path: \"/\", port: 80 }",
          "livenessProbe.httpGet: { path: \"/\", port: 80 }",
          "readinessProbe.exec.command: [\"curl\", \"localhost\"]",
        ],
        answer: 1,
        explain: "The scenario specifically calls for a *readiness* check via HTTP GET on '/' port 80 — that's `readinessProbe.httpGet`. tcpSocket only checks the port opens, not that '/' returns success; exec would need a real curl binary in the image.",
      },
      {
        id: "find-failed-liveness",
        type: "mc",
        title: "Find every failed liveness probe cluster-wide",
        scenario: "You need to find every Pod across every namespace (qa, staging, prod, ...) whose liveness probe has failed recently — without opening `kubectl describe pod` one namespace at a time.",
        task: "Which approach actually scales to this?",
        options: [
          "kubectl get events -A -o json, then filter entries whose message contains \"Liveness probe failed\"",
          "kubectl get pods -A --field-selector=status.phase=Failed",
          "kubectl top pods -A",
          "kubectl logs -A --previous",
        ],
        answer: 0,
        explain: "Events (not Pod phase, not `top`, not logs) are where probe failures are recorded, and they're queryable cluster-wide in one shot: `kubectl get events -A -o json | jq -r '.items[] | select(.message | contains(\"Liveness probe failed\")) | .involvedObject.namespace + \"/\" + .involvedObject.name'`.",
      },
      {
        id: "force-delete-pod",
        type: "command",
        title: "Force-remove a stuck Pod",
        scenario: "Pod `busybox` ran a bad command and is stuck terminating — `kubectl delete pod busybox` was already issued a while ago but it's still hanging around.",
        task: "Type the kubectl command to remove it immediately, skipping the graceful termination wait.",
        placeholder: "kubectl delete pod ...",
        matchMode: "all",
        accept: ["kubectl\\s+delete\\s+(pod|po)\\s+busybox", "--force", "--grace-period=0"],
        hint: "Two flags together: `--force` and `--grace-period=0` — one alone isn't enough on most kubectl versions.",
        solution: "kubectl delete po busybox --force --grace-period=0",
      },
      {
        id: "top-containers",
        type: "command",
        title: "Break resource usage down per container",
        scenario: "Pod `multi` has three containers. `kubectl top pod multi` gives you one combined CPU/memory figure, but you need to know which specific container is actually consuming the resources.",
        task: "Type the kubectl command that shows per-container usage for this Pod.",
        placeholder: "kubectl top pod ...",
        accept: ["^kubectl\\s+top\\s+pod\\s+multi\\s+--containers$"],
        hint: "Add `--containers` to `kubectl top pod <name>` to break the total down by container instead of combining it.",
        solution: "kubectl top pod multi --containers",
      },
      {
        id: "explain-probe-field",
        type: "command",
        title: "Look up a field without leaving the terminal",
        scenario: "Mid-exam, you can't remember the exact nested field names available under a container's liveness probe, and want to check without switching to a browser tab.",
        task: "Type the kubectl command that prints the schema for a container's `livenessProbe` field directly in the terminal.",
        placeholder: "kubectl explain ...",
        accept: ["^kubectl\\s+explain\\s+pod\\.spec\\.containers\\.livenessProbe$"],
        hint: "`kubectl explain <type>.<nested>.<path>` walks the live API schema on the cluster you're connected to — no internet access required.",
        solution: "kubectl explain pod.spec.containers.livenessProbe",
      },
    ],
  });
})();
