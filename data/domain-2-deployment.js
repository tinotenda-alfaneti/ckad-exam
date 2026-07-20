/* Domain 2 — Application Deployment (20%) */
(function () {
  window.CKAD_DOMAINS = window.CKAD_DOMAINS || [];

  window.CKAD_DOMAINS.push({
    id: "deployment",
    title: "Application Deployment",
    weight: 20,
    blurb: "Deployments and rolling updates, Helm, Kustomize, and how to reason about rollout strategies like blue/green and canary.",

    topics: [
      {
        id: "deployments",
        title: "Deployments and rolling updates",
        html: `
          <p>A <b>Deployment</b> manages a <b>ReplicaSet</b>, which manages Pods. You almost never create a ReplicaSet directly — the Deployment is the layer that gives you declarative updates, rollback, and rollout history.</p>
          <h4>Rollout mechanics</h4>
          <ul>
            <li><code class="inline">strategy.type: RollingUpdate</code> (default) replaces Pods gradually; <code class="inline">Recreate</code> kills all old Pods before creating new ones (causes downtime, but guarantees no two versions run at once).</li>
            <li><code class="inline">maxUnavailable</code> / <code class="inline">maxSurge</code> control how aggressively the rollout proceeds (as counts or percentages).</li>
            <li>Every change to the Pod template creates a new <b>revision</b>, tracked via ReplicaSet history (kept per <code class="inline">revisionHistoryLimit</code>).</li>
          </ul>
          <pre class="code-block">apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
spec:
  replicas: 3
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxUnavailable: 1
      maxSurge: 1
  selector:
    matchLabels: { app: web }
  template:
    metadata:
      labels: { app: web }
    spec:
      containers:
        - name: web
          image: web:1.0</pre>
          <h4>Key commands</h4>
          <pre class="code-block">kubectl set image deployment/web web=web:2.0
kubectl rollout status deployment/web
kubectl rollout history deployment/web
kubectl rollout undo deployment/web            # back one revision
kubectl rollout undo deployment/web --to-revision=2
kubectl rollout pause deployment/web           # batch several changes
kubectl rollout resume deployment/web
kubectl scale deployment/web --replicas=5
kubectl autoscale deployment/web --min=2 --max=10 --cpu-percent=80</pre>
          <div class="callout">A rollout only creates a new revision if the <b>Pod template</b> changes (image, env, labels, etc.). Scaling replicas alone does not create a new revision.</div>
        `,
        docs: [
          { label: "Deployments", url: "https://kubernetes.io/docs/concepts/workloads/controllers/deployment/" },
        ],
      },
      {
        id: "helm",
        title: "Use the Helm package manager",
        html: `
          <p>Helm is the de-facto package manager for Kubernetes. A <b>chart</b> is a bundle of templated manifests; a <b>release</b> is a chart deployed with a specific set of values into a cluster; a <b>repository</b> hosts charts for discovery.</p>
          <h4>Chart anatomy</h4>
          <pre class="code-block">mychart/
  Chart.yaml        # name, version, apiVersion
  values.yaml       # default configuration values
  templates/        # Go-templated manifests, referencing .Values.*
  charts/           # vendored sub-charts (dependencies)</pre>
          <h4>Core commands</h4>
          <pre class="code-block">helm repo add bitnami https://charts.bitnami.com/bitnami
helm repo update
helm search repo nginx
helm install my-release bitnami/nginx --set service.type=ClusterIP
helm upgrade my-release bitnami/nginx --set replicaCount=3
helm upgrade --install my-release bitnami/nginx   # install if absent, else upgrade
helm rollback my-release 1
helm uninstall my-release
helm list
helm status my-release
helm show values bitnami/nginx
helm template my-release bitnami/nginx            # render manifests locally, no install
helm install -f myvalues.yaml -f override.yaml my-release bitnami/nginx   # layer multiple values files, last one wins
helm list --pending -A                            # find releases stuck mid install/upgrade/rollback, any namespace</pre>
          <p>The CKAD exam expects you to <i>use</i> existing charts (install/upgrade/rollback/uninstall, override values), not necessarily author complex charts from scratch.</p>
        `,
        docs: [
          { label: "Helm Docs", url: "https://helm.sh/docs/" },
          { label: "Helm Quickstart", url: "https://helm.sh/docs/intro/quickstart/" },
        ],
      },
      {
        id: "kustomize",
        title: "Kustomize",
        html: `
          <p>Kustomize applies template-free, patch-based customization on top of plain YAML. It's built into <code class="inline">kubectl</code> via <code class="inline">-k</code>. A <code class="inline">kustomization.yaml</code> lists base resources and patches/overlays to apply.</p>
          <pre class="code-block">base/
  kustomization.yaml
  deployment.yaml
  service.yaml
overlays/
  production/
    kustomization.yaml    # references ../../base, adds patches
  staging/
    kustomization.yaml</pre>
          <pre class="code-block"># base/kustomization.yaml
resources:
  - deployment.yaml
  - service.yaml

# overlays/production/kustomization.yaml
resources:
  - ../../base
namePrefix: prod-
replicas:
  - name: web
    count: 5
patches:
  - path: increase-memory.yaml</pre>
          <pre class="code-block">kubectl apply -k overlays/production
kubectl kustomize overlays/production   # render only, no apply</pre>
          <h4>Common customizations</h4>
          <ul>
            <li><code class="inline">namePrefix</code> / <code class="inline">nameSuffix</code> — rename all resources consistently.</li>
            <li><code class="inline">commonLabels</code> / <code class="inline">commonAnnotations</code> — stamp metadata across every resource.</li>
            <li><code class="inline">configMapGenerator</code> / <code class="inline">secretGenerator</code> — generate ConfigMaps/Secrets with content-hash suffixes so changes trigger rollouts.</li>
            <li><code class="inline">images</code> — override image name/tag without touching the base YAML.</li>
            <li><code class="inline">patches</code> (strategic merge or JSON 6902) — targeted field overrides per environment.</li>
          </ul>
        `,
        docs: [
          { label: "Kustomize Reference", url: "https://kubectl.docs.kubernetes.io/references/kustomize/" },
          { label: "Declarative Management with Kustomize", url: "https://kubernetes.io/docs/tasks/manage-kubernetes-objects/kustomization/" },
        ],
      },
      {
        id: "strategies",
        title: "Deployment strategies: rolling, blue/green, canary",
        html: `
          <p>Kubernetes' Deployment object natively implements <b>rolling updates</b>. Blue/green and canary are strategies you compose yourself, typically using labels, multiple Deployments, and a Service selector — or a mesh/ingress controller for traffic splitting.</p>
          <h4>Rolling update</h4>
          <p>Gradually swaps old Pods for new ones within a single Deployment. No extra infrastructure needed; built-in via <code class="inline">maxUnavailable</code>/<code class="inline">maxSurge</code>. Risk: both versions serve traffic simultaneously during rollout.</p>
          <h4>Blue/green</h4>
          <p>Run two full environments (Deployments) — "blue" (current) and "green" (new) — simultaneously. A Service's label selector points at "blue" until the "green" environment is validated, then the selector is switched (e.g. changing <code class="inline">version: blue</code> to <code class="inline">version: green</code>) to cut over instantly. Rollback is just switching the selector back.</p>
          <pre class="code-block"># Cut traffic from blue to green:
kubectl patch service web -p '{"spec":{"selector":{"version":"green"}}}'</pre>
          <h4>Canary</h4>
          <p>Run a small subset of new-version Pods alongside the stable version, both matched by the same Service selector (e.g. matching on <code class="inline">app: web</code> but not <code class="inline">version</code>), so a fraction of traffic hits the canary. Scale the canary Deployment's replica count up gradually while watching metrics; roll all the way over, or roll back by scaling it to zero.</p>
          <pre class="code-block">apiVersion: apps/v1
kind: Deployment
metadata:
  name: web-canary
spec:
  replicas: 1              # small fraction of total Pods
  selector:
    matchLabels: { app: web, track: canary }
  template:
    metadata:
      labels: { app: web, track: canary }
    spec:
      containers:
        - name: web
          image: web:2.0-rc1</pre>
          <div class="callout">Exam framing: you'll usually be asked to <i>recognize</i> which strategy a described scenario uses, or to implement a rolling update / trigger a rollback — not to build a service mesh.</div>
        `,
        docs: [
          { label: "Deployments — Strategy", url: "https://kubernetes.io/docs/concepts/workloads/controllers/deployment/#strategy" },
          { label: "Services", url: "https://kubernetes.io/docs/concepts/services-networking/service/" },
        ],
      },
    ],

    quiz: [
      {
        q: "Which Deployment strategy type takes down all old Pods before creating new ones?",
        options: ["RollingUpdate", "Recreate", "BlueGreen", "Canary"],
        answer: 1,
        explain: "Recreate causes a brief outage by design — all old Pods terminate before any new ones start. There is no built-in BlueGreen/Canary strategy type.",
      },
      {
        q: "After `kubectl set image deployment/web web=web:2.0`, the rollout seems stuck with new Pods `CrashLoopBackOff`. What's the fastest recovery?",
        options: [
          "kubectl delete deployment web",
          "kubectl rollout undo deployment/web",
          "kubectl scale deployment/web --replicas=0",
          "kubectl edit deployment web and manually re-type the old image",
        ],
        answer: 1,
        explain: "rollout undo reverts to the previous revision automatically — no need to remember or retype the old image tag.",
      },
      {
        q: "Which change to a Deployment does NOT create a new rollout revision?",
        options: [
          "Changing the container image tag",
          "Changing `replicas` from 3 to 5",
          "Adding an environment variable to the Pod template",
          "Changing a label in the Pod template metadata",
        ],
        answer: 1,
        explain: "Only changes to the Pod template trigger a new revision/rollout. Scaling replicas is handled directly by the ReplicaSet without a new template revision.",
      },
      {
        q: "In Helm terminology, what is a 'release'?",
        options: [
          "A versioned package of chart templates",
          "A specific instance of a chart deployed into a cluster with a given configuration",
          "A remote repository hosting charts",
          "A Kubernetes API version",
        ],
        answer: 1,
        explain: "The chart is the package; a release is what you get when that chart is installed with a particular set of values.",
      },
      {
        q: "Which command renders a chart's manifests locally without installing anything?",
        options: ["helm install --dry-run", "helm template", "helm show values", "helm lint"],
        answer: 1,
        explain: "`helm template` renders final YAML client-side. (`helm install --dry-run` also renders, but `helm template` is the dedicated render-only command and doesn't require Tiller/cluster context historically.)",
      },
      {
        q: "In Kustomize, which generator produces a ConfigMap with a content-hash suffix so that changing its data automatically triggers a rollout of Deployments referencing it?",
        options: ["resources", "configMapGenerator", "patches", "commonAnnotations"],
        answer: 1,
        explain: "configMapGenerator (and secretGenerator) append a hash of the content to the generated object's name, so consumers referencing it pick up the change on the next apply.",
      },
      {
        q: "How do you apply a Kustomize overlay directory directly with kubectl?",
        options: ["kubectl apply -f kustomization.yaml", "kubectl apply -k <dir>", "kubectl kustomize apply <dir>", "kubectl create -kustomize <dir>"],
        answer: 1,
        explain: "`-k` tells kubectl to treat the path as a kustomization directory, running the build step before applying.",
      },
      {
        q: "You want to shift traffic instantly from an old environment to a fully-tested new one, with an instant rollback path if something's wrong. Which strategy fits best?",
        options: ["Rolling update", "Blue/green", "Canary", "Recreate"],
        answer: 1,
        explain: "Blue/green keeps both environments running and switches a Service selector atomically — instant cutover and instant rollback.",
      },
      {
        q: "A canary Deployment and the stable Deployment both need to receive traffic from the same Service. What must be true of their Pod labels?",
        options: [
          "They must be identical, including any version/track label",
          "They must share the labels the Service selector matches on, but may differ in labels the selector ignores (e.g. a `track` label)",
          "They must be in different namespaces",
          "The canary Pods must have no labels at all",
        ],
        answer: 1,
        explain: "A Service routes to any Pod matching its selector. Sharing `app: web` while differing on an unselected `track: canary` label lets both versions receive traffic from the same Service.",
      },
      {
        q: "Deployment `my-app-v1` runs 3 replicas and `my-app-v2` runs 1 replica; both label their Pods `app: my-app` plus a distinct `version` label, and a single Service selects only on `app: my-app`. Roughly what share of traffic does v2 get?",
        options: ["50%", "About 25% (1 of the 4 total ready Pods)", "100% — the newest Deployment always wins", "0% until the Service is edited"],
        answer: 1,
        explain: "The Service load-balances evenly across every Pod matching `app: my-app`, regardless of which Deployment created it — with 3 v1 Pods and 1 v2 Pod, v2 gets roughly 1-in-4 requests. Scaling replica counts is exactly how you dial a canary's traffic share up or down.",
      },
      {
        q: "Which command shows a Helm chart's full default `values.yaml` before you install it, so you know what's overridable?",
        options: ["helm inspect chart", "helm show values <chart>", "helm get values <release>", "helm template --values"],
        answer: 1,
        explain: "`helm show values bitnami/nginx` prints the chart's default values — the fastest way to discover what `--set` keys are available before installing.",
      },
      {
        q: "What does `helm list --pending -A` surface?",
        options: [
          "Releases waiting on a human approval gate",
          "Releases across all namespaces that are stuck mid-install/upgrade/rollback",
          "Charts available in added repos but not yet installed",
          "Deployments with unfinished rolling updates",
        ],
        answer: 1,
        explain: "`--pending` filters to releases whose status is pending-install/pending-upgrade/pending-rollback — usually a sign something went wrong mid-operation. `-A` scans every namespace.",
      },
      {
        q: "`helm list` in a given namespace shows nothing, but you know a release was attempted there and something went wrong mid-install. Which command reveals it?",
        options: ["helm list --failed", "helm -n <namespace> ls -a (or --all)", "helm status --all-namespaces", "helm history -n <namespace>"],
        answer: 1,
        explain: "Plain `helm list`/`ls` hides releases in non-deployed states by default; `-a`/`--all` includes pending-install, pending-upgrade, and failed releases too.",
      },
      {
        q: "You have a single, already-running Pod named `web-api`. You need it turned into a horizontally-scalable, self-healing 3-replica workload without changing its container spec, and the original standalone Pod removed once migrated. What's the correct move?",
        options: [
          "Add `replicas: 3` directly to the Pod manifest",
          "Wrap the Pod's spec under a Deployment's `template`, add `selector.matchLabels` and `replicas: 3`, then delete the original standalone Pod",
          "Run `kubectl scale pod/<name> --replicas=3`",
          "Nothing needed — Kubernetes auto-converts a Pod into a Deployment after repeated restarts",
        ],
        answer: 1,
        explain: "Pods don't have a `replicas` field and can't be scaled directly — a Deployment is a separate object that owns a Pod template. Migrating means restructuring the existing Pod spec into `spec.template.spec` under a new Deployment, then removing the standalone Pod so it isn't orphaned outside the Deployment's management.",
      },
    ],

    exercises: [
      {
        id: "rollout-undo",
        type: "command",
        title: "Roll back a bad deployment",
        scenario: "Deployment `api` was just updated to a broken image and Pods are crash-looping. You want to revert to the previous working revision.",
        task: "Type the kubectl command to undo the last rollout of Deployment `api`.",
        placeholder: "kubectl rollout ...",
        accept: ["^kubectl\\s+rollout\\s+undo\\s+deployment(/|\\s+)api$"],
        hint: "`kubectl rollout undo deployment/<name>` reverts to the immediately preceding revision. Add `--to-revision=N` to target a specific one.",
        solution: "kubectl rollout undo deployment/api",
      },
      {
        id: "scale-vs-rollout",
        type: "mc",
        title: "Does this create a new revision?",
        scenario: "You run `kubectl scale deployment/api --replicas=6`. Nothing else about the Deployment changes.",
        task: "Does this action create a new rollout revision?",
        options: ["Yes — any kubectl write creates a revision", "No — only Pod template changes create a new revision", "Only if replicas increases by more than 2", "Only in Recreate strategy"],
        answer: 1,
        explain: "Revisions track Pod template history. Scaling only changes the ReplicaSet's desired count, not the template, so no new revision is recorded.",
      },
      {
        id: "helm-upgrade",
        type: "command",
        title: "Upgrade a Helm release",
        scenario: "Release `shop` (chart `bitnami/nginx`) is already installed. You need to upgrade it, setting `replicaCount` to `3`, and install it fresh if for some reason it doesn't already exist.",
        task: "Type the helm command that upgrades if present, or installs if absent, setting replicaCount=3.",
        placeholder: "helm upgrade ...",
        accept: [
          "^helm\\s+upgrade\\s+--install\\s+shop\\s+bitnami/nginx\\s+--set\\s+replicaCount=3$",
          "^helm\\s+upgrade\\s+shop\\s+bitnami/nginx\\s+--install\\s+--set\\s+replicaCount=3$",
        ],
        hint: "The `--install` flag on `helm upgrade` makes it idempotent: install if the release doesn't exist yet, upgrade if it does.",
        solution: "helm upgrade --install shop bitnami/nginx --set replicaCount=3",
      },
      {
        id: "strategy-pick",
        type: "mc",
        title: "Pick the right strategy",
        scenario: "You want to expose a new version to just 5% of production traffic, watch error rates, and gradually increase that share if things look healthy — without provisioning a second full-scale environment.",
        task: "Which strategy is being described?",
        options: ["Recreate", "Blue/green", "Canary", "Rolling update with maxSurge: 0"],
        answer: 2,
        explain: "Canary releases run a small subset of new-version Pods alongside the stable ones and gradually shift the traffic share — exactly this gradual, metrics-driven ramp-up.",
      },
      {
        id: "deploy-create-imperative",
        type: "command",
        title: "Scaffold a Deployment imperatively",
        scenario: "You need a Deployment named `nginx` using image `nginx:1.18.0`, running 2 replicas, with containers declaring port 80 — created in one imperative command, no YAML file.",
        task: "Type the imperative kubectl command.",
        placeholder: "kubectl create deployment ...",
        matchMode: "all",
        accept: ["kubectl\\s+create\\s+deploy(ment)?\\s+nginx", "--image=nginx:1\\.18\\.0", "--replicas=2", "--port=80"],
        hint: "`kubectl create deployment <name> --image=<image>:<tag> --replicas=<n> --port=<containerPort>` — `deploy` is an accepted shorthand for `deployment`.",
        solution: "kubectl create deployment nginx --image=nginx:1.18.0 --replicas=2 --port=80",
      },
      {
        id: "rollout-to-revision",
        type: "command",
        title: "Roll back to a specific revision",
        scenario: "Deployment `nginx` has gone through several revisions. Revision 2 is the last one known to work well, and you don't want just 'one step back' — you want that exact revision restored.",
        task: "Type the kubectl command to roll back Deployment `nginx` specifically to revision 2.",
        placeholder: "kubectl rollout undo ...",
        accept: ["^kubectl\\s+rollout\\s+undo\\s+deploy(ment)?(/|\\s+)nginx\\s+--to-revision=2$"],
        hint: "Add `--to-revision=<N>` to `kubectl rollout undo deployment/<name>` to target a specific revision instead of just the previous one.",
        solution: "kubectl rollout undo deployment nginx --to-revision=2",
      },
      {
        id: "hpa-create",
        type: "command",
        title: "Autoscale a Deployment",
        scenario: "Deployment `nginx` should scale automatically between 5 and 10 replicas, targeting 80% average CPU utilization.",
        task: "Type the imperative kubectl command to set this up.",
        placeholder: "kubectl autoscale ...",
        matchMode: "all",
        accept: ["kubectl\\s+autoscale\\s+deploy(ment)?\\s+nginx", "--min=5", "--max=10", "--cpu-percent=80"],
        hint: "`kubectl autoscale deployment <name> --min=<n> --max=<n> --cpu-percent=<pct>` creates a HorizontalPodAutoscaler object targeting that Deployment.",
        solution: "kubectl autoscale deployment nginx --min=5 --max=10 --cpu-percent=80",
      },
      {
        id: "rollout-pause-resume",
        type: "mc",
        title: "Batch several changes into one rollout",
        scenario: "You need to bump the image tag, add an env var, and change a resource limit on Deployment `nginx` — but you want all three changes to trigger a single rollout instead of three separate ones.",
        task: "Which pair of commands bookends this?",
        options: [
          "kubectl rollout pause deployment/nginx … (make changes) … kubectl rollout resume deployment/nginx",
          "kubectl scale deployment/nginx --replicas=0 … (make changes) … kubectl scale back up",
          "kubectl delete deployment/nginx … (make changes) … kubectl apply -f",
          "kubectl rollout undo deployment/nginx … (make changes) … kubectl rollout status",
        ],
        answer: 0,
        explain: "`kubectl rollout pause` stops the controller from acting on Pod template changes until you `kubectl rollout resume` — every edit made while paused is batched into a single rollout on resume.",
      },
      {
        id: "helm-values-file",
        type: "command",
        title: "Install a Helm chart with a custom values file",
        scenario: "You have a local chart directory `./redis` and a values override file `myvalues.yaml` in the current directory. You want a release named `myredis`.",
        task: "Type the helm command to install this chart with that values file.",
        placeholder: "helm install ...",
        matchMode: "all",
        accept: ["helm\\s+install", "-f\\s+myvalues\\.yaml", "myredis", "\\./redis"],
        hint: "`-f <file>` on `helm install`/`helm upgrade` layers a values file on top of the chart's defaults; you can pass `-f` more than once to layer several.",
        solution: "helm install -f myvalues.yaml myredis ./redis",
      },
      {
        id: "helm-find-pending",
        type: "command",
        title: "Find a stuck Helm release",
        scenario: "Namespace `ops` should have a release called `checkout-api`, but `helm -n ops list` shows nothing. You suspect the install failed partway through.",
        task: "Type the helm command that would reveal it, including releases in non-deployed states.",
        placeholder: "helm ...",
        matchMode: "all",
        accept: ["helm", "-n\\s+ops", "(ls|list)", "-a\\b|--all\\b"],
        hint: "Add `-a` (or `--all`) to `helm list`/`helm ls` to include releases sitting in pending-install, pending-upgrade, or failed states — hidden by the default listing.",
        solution: "helm -n ops list -a",
      },
      {
        id: "helm-upgrade-latest",
        type: "command",
        title: "Upgrade to the newest available chart version",
        scenario: "Release `billing-api` (from chart `bitnami/nginx`, in namespace `ops`) is already installed. A newer chart version has been published to the repo and repos are already up to date. You just want the latest available version — no specific `--version` pin.",
        task: "Type the helm command to upgrade this release to whatever the latest available chart version is.",
        placeholder: "helm upgrade ...",
        matchMode: "all",
        accept: ["helm\\s+(-n\\s+ops\\s+)?upgrade", "billing-api", "bitnami/nginx", "ops"],
        hint: "`helm upgrade <release> <chart>` without a `--version` flag resolves to the newest chart version present in your local repo cache — run `helm repo update` first if you're not sure it's current. Don't forget `-n ops` since the release lives outside the default namespace.",
        solution: "helm -n ops upgrade billing-api bitnami/nginx",
      },
    ],
  });
})();
