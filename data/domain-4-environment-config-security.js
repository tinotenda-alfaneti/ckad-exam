/* Domain 4 — Application Environment, Configuration and Security (25%) */
(function () {
  window.CKAD_DOMAINS = window.CKAD_DOMAINS || [];

  window.CKAD_DOMAINS.push({
    id: "environment-config-security",
    title: "Application Environment, Configuration and Security",
    weight: 25,
    blurb: "The largest domain: extending the API, RBAC and admission control, resource governance, ConfigMaps/Secrets, ServiceAccounts, and Pod security.",

    topics: [
      {
        id: "crds",
        title: "Discover and use resources that extend Kubernetes",
        html: `
          <p>Kubernetes' API can be extended with new resource types beyond the built-ins, using <b>CustomResourceDefinitions (CRDs)</b>. An <b>Operator</b> pairs a CRD with a controller that watches those custom objects and reconciles real-world state to match — encoding operational knowledge (backups, failover, upgrades) as code.</p>
          <pre class="code-block">apiVersion: apiextensions.k8s.io/v1
kind: CustomResourceDefinition
metadata:
  name: databases.example.com
spec:
  group: example.com
  names:
    kind: Database
    plural: databases
  scope: Namespaced
  versions:
    - name: v1
      served: true
      storage: true
      schema:
        openAPIV3Schema:
          type: object
          properties:
            spec:
              type: object
              properties:
                engine: { type: string }</pre>
          <p>Once the CRD is installed, custom objects are created and queried exactly like built-in resources:</p>
          <pre class="code-block">kubectl get crds
kubectl explain database.spec          # works once the CRD is registered
kubectl get databases
kubectl api-resources | grep example.com</pre>
          <div class="callout">The exam won't ask you to write a controller — it expects you to discover what CRDs exist on a cluster (<code class="inline">kubectl get crds</code>, <code class="inline">kubectl api-resources</code>) and create/edit instances of a custom resource just like any other manifest.</div>
        `,
        docs: [
          { label: "Custom Resources", url: "https://kubernetes.io/docs/concepts/extend-kubernetes/api-extension/custom-resources/" },
          { label: "Custom Resource Definitions", url: "https://kubernetes.io/docs/tasks/extend-kubernetes/custom-resources/custom-resource-definitions/" },
        ],
      },
      {
        id: "authn-authz",
        title: "Authentication, authorization and admission control",
        html: `
          <p>Every API request goes through three stages in order: <b>Authentication</b> (who are you?) → <b>Authorization</b> (are you allowed to do this?) → <b>Admission Control</b> (should this specific request be mutated or rejected by policy?).</p>
          <h4>Authentication</h4>
          <p>Identifies the caller — a user (via client cert, token, OIDC) or a Pod's <b>ServiceAccount</b> (via a projected/mounted token). CKAD focuses mostly on the ServiceAccount side.</p>
          <h4>Authorization: RBAC</h4>
          <p><b>Role</b>/<b>ClusterRole</b> define a set of permitted verbs on resources. <b>RoleBinding</b>/<b>ClusterRoleBinding</b> grant a Role/ClusterRole to a subject (User, Group, or ServiceAccount). Role+RoleBinding are namespaced; ClusterRole+ClusterRoleBinding are cluster-wide (a ClusterRole can also be bound namespace-locally via a RoleBinding).</p>
          <pre class="code-block">apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  namespace: dev
  name: pod-reader
rules:
  - apiGroups: [""]
    resources: ["pods"]
    verbs: ["get", "list", "watch"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: read-pods
  namespace: dev
subjects:
  - kind: ServiceAccount
    name: monitoring
    namespace: dev
roleRef:
  kind: Role
  name: pod-reader
  apiGroup: rbac.authorization.k8s.io</pre>
          <pre class="code-block">kubectl create role pod-reader --verb=get,list,watch --resource=pods -n dev
kubectl create rolebinding read-pods --role=pod-reader --serviceaccount=dev:monitoring -n dev
kubectl auth can-i list pods --as=system:serviceaccount:dev:monitoring -n dev</pre>
          <h4>Admission control</h4>
          <p>Runs after authorization, on the API server, and can mutate or reject a request. Includes built-ins (e.g. <code class="inline">LimitRanger</code>, <code class="inline">ResourceQuota</code>) and extensibility points: <b>MutatingAdmissionWebhook</b> and <b>ValidatingAdmissionWebhook</b> (custom policy servers), plus the built-in declarative <b>ValidatingAdmissionPolicy</b> (CEL-based). <b>Pod Security Admission</b> enforces Pod Security Standards at the namespace level via labels.</p>
        `,
        docs: [
          { label: "RBAC Authorization", url: "https://kubernetes.io/docs/reference/access-control/rbac/" },
          { label: "Controlling Access to the API", url: "https://kubernetes.io/docs/concepts/security/controlling-access/" },
          { label: "Admission Controllers", url: "https://kubernetes.io/docs/reference/access-control/admission-controllers/" },
        ],
      },
      {
        id: "resource-management",
        title: "Requests, limits, and quotas",
        html: `
          <p>Every container can declare <code class="inline">resources.requests</code> (what the scheduler reserves for it — used for placement) and <code class="inline">resources.limits</code> (the hard ceiling enforced at runtime).</p>
          <pre class="code-block">resources:
  requests:
    cpu: "250m"
    memory: "128Mi"
  limits:
    cpu: "500m"
    memory: "256Mi"</pre>
          <ul>
            <li>Exceeding a <b>memory</b> limit gets the container <code class="inline">OOMKilled</code>.</li>
            <li>Exceeding a <b>CPU</b> limit just throttles the container — it isn't killed.</li>
            <li>No <code class="inline">requests</code> set means the scheduler treats the Pod as needing negligible resources, which can lead to node overcommit.</li>
          </ul>
          <h4>LimitRange</h4>
          <p>A namespaced object that sets default requests/limits (and min/max bounds) automatically applied to containers that don't specify their own.</p>
          <pre class="code-block">apiVersion: v1
kind: LimitRange
metadata:
  name: defaults
  namespace: dev
spec:
  limits:
    - default: { cpu: "500m", memory: "256Mi" }
      defaultRequest: { cpu: "250m", memory: "128Mi" }
      type: Container</pre>
          <h4>ResourceQuota</h4>
          <p>A namespaced cap on total resource consumption or object counts across all Pods in that namespace.</p>
          <pre class="code-block">apiVersion: v1
kind: ResourceQuota
metadata:
  name: dev-quota
  namespace: dev
spec:
  hard:
    requests.cpu: "4"
    requests.memory: 8Gi
    limits.cpu: "8"
    limits.memory: 16Gi
    pods: "20"</pre>
          <p>Both can also be scaffolded imperatively instead of hand-writing YAML:</p>
          <pre class="code-block">kubectl create quota dev-quota -n dev \\
  --hard=requests.cpu=4,requests.memory=8Gi,limits.cpu=8,limits.memory=16Gi,pods=20</pre>
          <div class="callout warn">If a namespace has a ResourceQuota, every new Pod's containers <b>must</b> explicitly set requests/limits for the constrained resources — creation is rejected otherwise (unless a LimitRange supplies defaults).</div>
        `,
        docs: [
          { label: "Resource Management for Pods and Containers", url: "https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/" },
          { label: "Resource Quotas", url: "https://kubernetes.io/docs/concepts/policy/resource-quotas/" },
          { label: "Limit Ranges", url: "https://kubernetes.io/docs/concepts/policy/limit-range/" },
        ],
      },
      {
        id: "configmaps",
        title: "Understand ConfigMaps",
        html: `
          <p>A <b>ConfigMap</b> stores non-sensitive configuration as key-value pairs, decoupled from image content, and can be consumed by Pods three ways.</p>
          <pre class="code-block">kubectl create configmap app-config \\
  --from-literal=LOG_LEVEL=debug \\
  --from-literal=FEATURE_X=enabled
kubectl create configmap app-files --from-file=app.properties
kubectl create configmap app-dir --from-file=./config-dir/
kubectl create configmap app-env --from-env-file=config.env   # each line "KEY=VALUE"; blank lines & #comments skipped</pre>
          <h4>1. Individual environment variable</h4>
          <pre class="code-block">env:
  - name: LOG_LEVEL
    valueFrom:
      configMapKeyRef:
        name: app-config
        key: LOG_LEVEL</pre>
          <h4>2. All keys as environment variables</h4>
          <pre class="code-block">envFrom:
  - configMapRef:
      name: app-config</pre>
          <h4>3. Mounted as files</h4>
          <pre class="code-block">volumes:
  - name: config-vol
    configMap:
      name: app-config
containers:
  - name: app
    volumeMounts:
      - name: config-vol
        mountPath: /etc/config</pre>
          <div class="callout">Env vars from a ConfigMap are only read <b>once, at container start</b> — updating the ConfigMap does not update already-running containers' environment variables. A volume-mounted ConfigMap file <i>does</i> update on the node (with a short propagation delay), but the app must reload the file itself to notice.</div>
        `,
        docs: [
          { label: "ConfigMaps", url: "https://kubernetes.io/docs/concepts/configuration/configmap/" },
        ],
      },
      {
        id: "secrets",
        title: "Create and consume Secrets",
        html: `
          <p>A <b>Secret</b> is structurally the same as a ConfigMap but intended for sensitive data. Values are base64-<i>encoded</i> (not encrypted) in the API by default — encryption-at-rest and RBAC restriction are what actually protects them.</p>
          <pre class="code-block">kubectl create secret generic db-creds \\
  --from-literal=username=admin \\
  --from-literal=password='S3cr3t!'
kubectl create secret docker-registry regcred \\
  --docker-server=... --docker-username=... --docker-password=...
kubectl create secret tls tls-secret --cert=path/to/cert --key=path/to/key</pre>
          <h4>Secret types</h4>
          <ul>
            <li><code class="inline">Opaque</code> — arbitrary user-defined key-value data (the default).</li>
            <li><code class="inline">kubernetes.io/dockerconfigjson</code> — registry credentials, used via <code class="inline">imagePullSecrets</code>.</li>
            <li><code class="inline">kubernetes.io/tls</code> — a cert/key pair.</li>
            <li><code class="inline">kubernetes.io/ssh-auth</code> — an SSH private key (e.g. for a git-sync sidecar): <code class="inline">kubectl create secret generic my-secret --type=kubernetes.io/ssh-auth --from-file=ssh-privatekey=id_rsa</code>.</li>
            <li><code class="inline">kubernetes.io/service-account-token</code> — long-lived SA tokens (legacy; modern clusters prefer projected, time-bound tokens).</li>
          </ul>
          <p>To read a Secret's actual value back out, decode the base64 yourself — <code class="inline">kubectl</code> never does it for you:</p>
          <pre class="code-block">kubectl get secret db-creds -o jsonpath='{.data.password}' | base64 -d</pre>
          <h4>Consuming a Secret</h4>
          <pre class="code-block">env:
  - name: DB_PASSWORD
    valueFrom:
      secretKeyRef:
        name: db-creds
        key: password
# or mounted as files:
volumes:
  - name: creds
    secret:
      secretName: db-creds
containers:
  - name: app
    volumeMounts:
      - name: creds
        mountPath: /etc/creds
        readOnly: true</pre>
          <div class="callout warn">Anyone who can <code class="inline">kubectl get secret -o yaml</code> or <code class="inline">exec</code> into a Pod mounting it can trivially read a Secret's contents — base64 is encoding, not protection. RBAC scoping of <code class="inline">get</code>/<code class="inline">list</code> on Secrets is the real control.</div>
        `,
        docs: [
          { label: "Secrets", url: "https://kubernetes.io/docs/concepts/configuration/secret/" },
        ],
      },
      {
        id: "serviceaccounts",
        title: "Understand ServiceAccounts",
        html: `
          <p>A <b>ServiceAccount</b> is an identity Pods use to authenticate to the API server (as opposed to a human User account). Every namespace has a <code class="inline">default</code> ServiceAccount automatically; Pods use it unless <code class="inline">serviceAccountName</code> specifies otherwise.</p>
          <pre class="code-block">kubectl create serviceaccount ci-bot -n dev</pre>
          <pre class="code-block">apiVersion: v1
kind: Pod
metadata:
  name: reporter
spec:
  serviceAccountName: ci-bot
  containers:
    - name: app
      image: reporter:1.0</pre>
          <ul>
            <li>Modern clusters mount a short-lived, audience-bound token via a <b>projected volume</b> (<code class="inline">BoundServiceAccountTokenVolume</code>) at <code class="inline">/var/run/secrets/kubernetes.io/serviceaccount/token</code>, refreshed automatically — you rarely need to manage the token Secret manually anymore.</li>
            <li><code class="inline">automountServiceAccountToken: false</code> on the Pod (or the ServiceAccount) stops the token being mounted at all — good practice for Pods that never call the API.</li>
            <li>Permissions come entirely from RBAC bindings to that ServiceAccount — the account itself grants nothing on its own.</li>
          </ul>
          <pre class="code-block">kubectl auth can-i create deployments --as=system:serviceaccount:dev:ci-bot -n dev
kubectl create token ci-bot -n dev   # mint a short-lived token for this ServiceAccount, e.g. to test it from outside the cluster</pre>
          <div class="callout">Least privilege: create a dedicated ServiceAccount per workload that needs API access, bind only the Roles it actually needs, and set <code class="inline">automountServiceAccountToken: false</code> everywhere else.</div>
        `,
        docs: [
          { label: "Service Accounts", url: "https://kubernetes.io/docs/concepts/security/service-accounts/" },
          { label: "Configure Service Accounts for Pods", url: "https://kubernetes.io/docs/tasks/configure-pod-container/configure-service-account/" },
        ],
      },
      {
        id: "security-context",
        title: "Application security: SecurityContext & capabilities",
        html: `
          <p>A <code class="inline">securityContext</code> can be set at the Pod level (applies to all containers) or the container level (overrides Pod-level for that container).</p>
          <pre class="code-block">apiVersion: v1
kind: Pod
metadata:
  name: secure-app
spec:
  securityContext:
    runAsUser: 1000
    runAsNonRoot: true
    fsGroup: 2000
  containers:
    - name: app
      image: app:1.0
      securityContext:
        allowPrivilegeEscalation: false
        readOnlyRootFilesystem: true
        capabilities:
          drop: ["ALL"]
          add: ["NET_BIND_SERVICE"]</pre>
          <h4>Key fields</h4>
          <ul>
            <li><code class="inline">runAsUser</code> / <code class="inline">runAsGroup</code> — UID/GID the process runs as, overriding the image's default.</li>
            <li><code class="inline">runAsNonRoot: true</code> — the kubelet refuses to start the container if it would run as UID 0.</li>
            <li><code class="inline">privileged: true</code> — gives the container almost all capabilities of the host (avoid; last resort for things like CNI/CSI plugins).</li>
            <li><code class="inline">allowPrivilegeEscalation: false</code> — blocks a process from gaining more privileges than its parent (e.g. via setuid binaries).</li>
            <li><code class="inline">readOnlyRootFilesystem: true</code> — root filesystem is mounted read-only; pair with an <code class="inline">emptyDir</code> for any directory the app must write to.</li>
            <li><code class="inline">capabilities.drop</code>/<code class="inline">add</code> — fine-grained Linux capabilities instead of full root; <code class="inline">drop: ["ALL"]</code> then add back only what's needed is the recommended baseline.</li>
            <li><code class="inline">fsGroup</code> — GID applied to mounted volumes so non-root processes can still read/write them.</li>
          </ul>
          <h4>Pod Security Admission</h4>
          <p>Namespace labels enforce cluster-wide baselines without per-Pod configuration:</p>
          <pre class="code-block">kubectl label namespace dev \\
  pod-security.kubernetes.io/enforce=restricted \\
  pod-security.kubernetes.io/warn=restricted</pre>
          <p>Levels: <code class="inline">privileged</code> (no restrictions), <code class="inline">baseline</code> (blocks known privilege escalations), <code class="inline">restricted</code> (heavily hardened — requires non-root, dropped capabilities, no host namespaces, etc.).</p>
        `,
        docs: [
          { label: "Configure a Security Context for a Pod or Container", url: "https://kubernetes.io/docs/tasks/configure-pod-container/security-context/" },
          { label: "Pod Security Standards", url: "https://kubernetes.io/docs/concepts/security/pod-security-standards/" },
        ],
      },
    ],

    quiz: [
      {
        q: "What lets you query and manipulate a completely new resource kind (not built into Kubernetes) using kubectl exactly like a built-in object?",
        options: ["A ConfigMap", "A CustomResourceDefinition (CRD)", "A ResourceQuota", "A LimitRange"],
        answer: 1,
        explain: "A CRD registers a new API type; once installed, its instances are queried/created just like Pods, Deployments, etc.",
      },
      {
        q: "Put the request-processing stages in the correct order.",
        options: [
          "Admission Control → Authentication → Authorization",
          "Authentication → Authorization → Admission Control",
          "Authorization → Admission Control → Authentication",
          "Admission Control → Authorization → Authentication",
        ],
        answer: 1,
        explain: "The API server always authenticates who you are, then authorizes whether you may perform the action, then runs admission controllers on the request.",
      },
      {
        q: "A namespaced Role grants `get,list,watch` on `pods`. Which object actually grants that Role to a ServiceAccount?",
        options: ["ClusterRole", "RoleBinding", "NetworkPolicy", "ResourceQuota"],
        answer: 1,
        explain: "A RoleBinding (namespaced) attaches a Role to a subject — User, Group, or ServiceAccount.",
      },
      {
        q: "A container has no memory `limit` set, and no `requests` either. A namespace-wide LimitRange with `defaultRequest` and `default` values for containers exists. What happens when the Pod is created?",
        options: [
          "Creation fails — requests/limits are always mandatory",
          "The LimitRange automatically applies its default request/limit to the container",
          "The container gets unlimited memory with no requests recorded",
          "The Pod is created but immediately OOMKilled",
        ],
        answer: 1,
        explain: "LimitRange exists precisely to backfill missing requests/limits with sane per-namespace defaults.",
      },
      {
        q: "A container hits its CPU `limit`. What happens to it?",
        options: ["It's OOMKilled", "It's throttled, not killed", "It's evicted from the node", "The Pod is marked Failed"],
        answer: 1,
        explain: "CPU is a compressible resource — exceeding the limit throttles the container's CPU time; it keeps running. Memory is incompressible, so exceeding its limit triggers OOMKill.",
      },
      {
        q: "You update a ConfigMap that's consumed via individual `env` / `configMapKeyRef` entries in an already-running Pod. What happens to that Pod's environment variables?",
        options: [
          "They update immediately",
          "They update on the next probe check",
          "They don't change — env vars are only read at container start",
          "The Pod is automatically restarted by the kubelet",
        ],
        answer: 2,
        explain: "Environment variables are injected once at container start; you must restart/recreate the Pod (e.g. via a rollout) to pick up ConfigMap changes consumed as env vars.",
      },
      {
        q: "Why is a Kubernetes Secret not considered a strong security boundary by itself?",
        options: [
          "Secrets are stored in plaintext with no encoding at all",
          "Values are only base64-encoded, not encrypted, and readable by anyone with get/exec access via RBAC",
          "Secrets can only be 64 characters long",
          "Secrets automatically expire after 24 hours",
        ],
        answer: 1,
        explain: "Base64 is a reversible encoding, not encryption. Real protection comes from RBAC restricting who can read the Secret object (or exec into Pods that mount it), plus encryption-at-rest at the etcd layer.",
      },
      {
        q: "A Pod doesn't specify `serviceAccountName`. Which ServiceAccount does it run as?",
        options: [
          "None — it runs with no identity",
          "The `default` ServiceAccount of its namespace",
          "The cluster-admin ServiceAccount",
          "It fails to schedule",
        ],
        answer: 1,
        explain: "Every namespace has an auto-created `default` ServiceAccount, used whenever a Pod doesn't request a specific one.",
      },
      {
        q: "Which securityContext setting stops a container from running as root (UID 0), refusing to start it if it would?",
        options: ["privileged: false", "runAsNonRoot: true", "readOnlyRootFilesystem: true", "capabilities.drop: [\"ALL\"]"],
        answer: 1,
        explain: "runAsNonRoot: true makes the kubelet reject starting the container if its effective UID would be 0.",
      },
      {
        q: "What's the recommended baseline for Linux capabilities in a hardened container spec?",
        options: [
          "Leave the image's default capability set untouched",
          "Set privileged: true so all capabilities are available if needed",
          "Drop ALL capabilities, then explicitly add back only the few actually required",
          "Capabilities can't be configured per-container, only per-node",
        ],
        answer: 2,
        explain: "capabilities: { drop: [\"ALL\"], add: [...] } follows least privilege — start from nothing and add back only what's demonstrably needed (e.g. NET_BIND_SERVICE).",
      },
      {
        q: "Which command mints a short-lived API token for an existing ServiceAccount — handy for testing what it can do from outside the cluster (e.g. with curl)?",
        options: ["kubectl create token <sa-name>", "kubectl get secret <sa-name>-token", "kubectl auth can-i --as=<sa-name>", "kubectl describe sa <sa-name>"],
        answer: 0,
        explain: "`kubectl create token <sa-name>` mints a fresh, time-bound token on demand — the modern replacement for manually reading a long-lived ServiceAccount token Secret.",
      },
      {
        q: "A ConfigMap is created with `kubectl create configmap app-env --from-env-file=config.env`. What must each meaningful line of config.env look like?",
        options: [
          "JSON objects, one per line",
          "KEY=VALUE pairs — blank lines and #comment lines are skipped",
          "YAML front matter with a --- separator",
          "Already base64-encoded KEY=VALUE pairs",
        ],
        answer: 1,
        explain: "`--from-env-file` parses simple KEY=VALUE lines (shell-env-file style) into ConfigMap data keys, ignoring blank lines and lines starting with #.",
      },
      {
        q: "Which Secret type is purpose-built for storing an SSH private key, e.g. for a git-sync sidecar?",
        options: ["Opaque", "kubernetes.io/tls", "kubernetes.io/ssh-auth", "kubernetes.io/basic-auth"],
        answer: 2,
        explain: "`kubernetes.io/ssh-auth` expects a `ssh-privatekey` data key and is the documented type for SSH credentials, distinct from the `kubernetes.io/tls` cert/key type.",
      },
      {
        q: "Both a Pod's `securityContext.runAsUser` and one of its container's `securityContext.runAsUser` are set, to different values. Which one wins for that container?",
        options: ["The Pod-level value always wins", "The container-level value wins for that container", "Kubernetes averages the two", "The Pod fails admission"],
        answer: 1,
        explain: "Container-level securityContext fields override Pod-level ones for that container. Pod-level values only apply where a container doesn't set its own.",
      },
      {
        q: "Which command shows a `kubernetes.io/service-account-token` Secret's `token` field already decoded, instead of raw base64?",
        options: ["kubectl get secret <name> -o yaml", "kubectl describe secret <name>", "kubectl get secret <name> -o json", "kubectl edit secret <name>"],
        answer: 1,
        explain: "`kubectl describe secret` decodes a few well-known fields (token, ca.crt, namespace) for certain built-in Secret types for readability — `-o yaml`/`-o json` always show the raw base64 regardless of type.",
      },
    ],

    exercises: [
      {
        id: "rbac-create",
        type: "command",
        title: "Grant read-only Pod access via RBAC",
        scenario: "ServiceAccount `viewer` in namespace `qa` needs to list and get Pods, but nothing else. A Role does not exist yet.",
        task: "Type the single imperative kubectl command that creates a Role named `pod-viewer` in namespace `qa` allowing get/list on pods.",
        placeholder: "kubectl create role ...",
        accept: [
          "^kubectl\\s+create\\s+role\\s+pod-viewer\\s+--verb=get,list\\s+--resource=pods\\s+-n\\s+qa$",
          "^kubectl\\s+create\\s+role\\s+pod-viewer\\s+-n\\s+qa\\s+--verb=get,list\\s+--resource=pods$",
        ],
        hint: "`kubectl create role <name> --verb=<v1>,<v2> --resource=<res> -n <namespace>` — you'd still need a RoleBinding afterward to attach it to the ServiceAccount.",
        solution: "kubectl create role pod-viewer --verb=get,list --resource=pods -n qa",
      },
      {
        id: "quota-diagnosis",
        type: "mc",
        title: "Diagnose a rejected Pod",
        scenario: "Namespace `billing` has a ResourceQuota with `requests.cpu` and `requests.memory` set. Creating a new Pod fails with: `pods \"worker\" is forbidden: failed quota: compute-quota: must specify limits.cpu,limits.memory`.",
        task: "What's the correct fix?",
        options: [
          "Delete the ResourceQuota",
          "Add explicit resources.requests and resources.limits to every container in the Pod spec",
          "Move the Pod to a different namespace",
          "Increase the ResourceQuota's pod count limit",
        ],
        answer: 1,
        explain: "Once a ResourceQuota constrains a resource, every Pod in that namespace must explicitly declare requests/limits for it (or rely on a LimitRange to supply defaults) — otherwise creation is rejected.",
      },
      {
        id: "secret-env",
        type: "command",
        title: "Create a generic Secret",
        scenario: "You need a Secret named `api-key` in the current namespace holding a single key `token` with value `abc123`.",
        task: "Type the imperative kubectl command to create this Secret.",
        placeholder: "kubectl create secret ...",
        accept: [
          "^kubectl\\s+create\\s+secret\\s+generic\\s+api-key\\s+--from-literal=token=abc123$",
        ],
        hint: "`kubectl create secret generic <name> --from-literal=<key>=<value>` — same shape as a ConfigMap, just a different resource type.",
        solution: "kubectl create secret generic api-key --from-literal=token=abc123",
      },
      {
        id: "sa-token-mount",
        type: "mc",
        title: "Reduce attack surface",
        scenario: "A Pod runs a static website and never calls the Kubernetes API. Its ServiceAccount token is nonetheless mounted by default at `/var/run/secrets/kubernetes.io/serviceaccount`.",
        task: "What's the best-practice fix?",
        options: [
          "Delete the default ServiceAccount from the namespace",
          "Set `automountServiceAccountToken: false` on the Pod (or its ServiceAccount)",
          "Add a NetworkPolicy blocking access to the API server",
          "Nothing — the token is harmless if unused",
        ],
        answer: 1,
        explain: "If a workload never needs to call the API, disabling automatic token mounting removes a credential that would otherwise sit on disk as an unnecessary attack surface.",
      },
      {
        id: "hardened-pod",
        type: "mc",
        title: "Spot the missing hardening field",
        scenario: "A container spec sets `runAsNonRoot: true` and `readOnlyRootFilesystem: true`, but still runs with the container image's full default Linux capability set, including some it doesn't need (e.g. `NET_RAW`, `SYS_CHROOT`).",
        task: "Which addition best follows least-privilege practice here?",
        options: [
          "Set `privileged: true` to simplify permission handling",
          "Add `capabilities: { drop: [\"ALL\"] }` and only add back capabilities actually required",
          "Remove `runAsNonRoot` since it's redundant",
          "Switch `readOnlyRootFilesystem` to false to avoid permission errors",
        ],
        answer: 1,
        explain: "Dropping ALL capabilities and adding back only what's demonstrably needed closes off the unused default capability set without breaking functionality that's actually required.",
      },
      {
        id: "configmap-from-env-file",
        type: "command",
        title: "Create a ConfigMap from a .env file",
        scenario: "You have a file `config.env` in the current directory containing lines like `var1=val1` and `var2=val2` (plus some blank lines and `#`-comments).",
        task: "Type the kubectl command to create a ConfigMap named `configmap3` from this file.",
        placeholder: "kubectl create configmap ...",
        accept: ["^kubectl\\s+create\\s+(configmap|cm)\\s+configmap3\\s+--from-env-file=config\\.env$"],
        hint: "`--from-env-file=<file>` (singular flag, whole file) is different from `--from-file=<file>` — it parses each line as a separate KEY=VALUE data entry instead of storing the whole file under one key.",
        solution: "kubectl create cm configmap3 --from-env-file=config.env",
      },
      {
        id: "secret-ssh-auth",
        type: "command",
        title: "Create an SSH-auth Secret",
        scenario: "You generated an SSH keypair and have a private key file `id_rsa` in the current directory. You need a Secret named `my-secret` of the proper type for SSH credentials, with the private key stored under the conventional `ssh-privatekey` data key.",
        task: "Type the kubectl command to create this Secret.",
        placeholder: "kubectl create secret ...",
        matchMode: "all",
        accept: ["kubectl\\s+create\\s+secret\\s+generic\\s+my-secret", "--type=[\"']?kubernetes\\.io/ssh-auth[\"']?", "--from-file=ssh-privatekey=id_rsa"],
        hint: "`--type=kubernetes.io/ssh-auth` plus `--from-file=ssh-privatekey=<path>` — the data key name (`ssh-privatekey`) is part of the type's contract, not arbitrary.",
        solution: "kubectl create secret generic my-secret --type=kubernetes.io/ssh-auth --from-file=ssh-privatekey=id_rsa",
      },
      {
        id: "sa-token-generate",
        type: "command",
        title: "Mint a token for a ServiceAccount",
        scenario: "ServiceAccount `myuser` already exists. You want to test what it's authorized to do by calling the API directly with curl, which needs a bearer token.",
        task: "Type the kubectl command that generates an API token for `myuser`.",
        placeholder: "kubectl create token ...",
        accept: ["^kubectl\\s+create\\s+token\\s+myuser$"],
        hint: "`kubectl create token <serviceaccount-name>` — the modern, short-lived way to get a usable bearer token without digging through Secret objects.",
        solution: "kubectl create token myuser",
      },
      {
        id: "resourcequota-imperative",
        type: "command",
        title: "Create a ResourceQuota imperatively",
        scenario: "Namespace `one` needs a ResourceQuota named `my-rq` capping requests at cpu=1 and memory=1Gi, and limits at cpu=2 and memory=2Gi.",
        task: "Type the imperative kubectl command to create this ResourceQuota (no YAML file).",
        placeholder: "kubectl create quota ...",
        matchMode: "all",
        accept: [
          "kubectl\\s+create\\s+quota\\s+my-rq",
          "(--namespace=one|-n\\s+one)",
          "requests\\.cpu=1\\b",
          "requests\\.memory=1Gi",
          "limits\\.cpu=2\\b",
          "limits\\.memory=2Gi",
        ],
        hint: "`kubectl create quota <name> --namespace=<ns> --hard=requests.cpu=1,requests.memory=1Gi,limits.cpu=2,limits.memory=2Gi` — one comma-separated `--hard` value.",
        solution: "kubectl create quota my-rq --namespace=one --hard=requests.cpu=1,requests.memory=1Gi,limits.cpu=2,limits.memory=2Gi",
      },
      {
        id: "crd-shortname",
        type: "mc",
        title: "Query a custom resource correctly",
        scenario: "A CRD defines `kind: Operator`, `plural: operators`, and `shortNames: [op]`. An instance named `operator-sample` already exists in the cluster.",
        task: "Which of these commands will NOT successfully list it?",
        options: ["kubectl get operators", "kubectl get operator", "kubectl get op", "kubectl get Operators"],
        answer: 3,
        explain: "Kubernetes API resource names are lowercase — `kubectl get Operators` (capital O) doesn't match any registered resource name/kind lookup and fails, while the plural, singular, and shortName forms all resolve correctly.",
      },
      {
        id: "secret-decode",
        type: "mc",
        title: "Decode a Secret's value",
        scenario: "You ran `kubectl get secret mysecret2 -o jsonpath='{.data.username}'` and got back the string `YWRtaW4=`.",
        task: "What is the actual value stored in the Secret?",
        options: ["YWRtaW4= (that's the real value)", "admin", "An irreversible encrypted hash", "An empty string — the Secret has no data"],
        answer: 1,
        explain: "Secret data is base64-encoded, not encrypted. Piping through `base64 -d` reverses it: `echo -n YWRtaW4= | base64 -d` prints `admin`.",
      },
      {
        id: "securitycontext-precedence",
        type: "mc",
        title: "Resolve a securityContext conflict",
        scenario: "A Pod sets `spec.securityContext.runAsUser: 1000` at the Pod level. Its one container additionally sets its own `securityContext.runAsUser: 2000`.",
        task: "Which UID does the container actually run as?",
        options: [
          "1000 — Pod-level settings always take priority",
          "2000 — container-level securityContext overrides the Pod-level value for that container",
          "It fails to start due to the conflicting settings",
          "0 (root), since conflicting values are ignored",
        ],
        answer: 1,
        explain: "Container-level securityContext fields override the Pod-level ones for that specific container wherever both set the same field. Pod-level settings only act as the default for containers that don't specify their own.",
      },
      {
        id: "sa-secret-decode-trick",
        type: "mc",
        title: "Read a ServiceAccount token fast",
        scenario: "ServiceAccount `deploy-bot` in namespace `ops` has an associated Secret of type `kubernetes.io/service-account-token`. You need to save its actual decoded token value to a file, without hand-building a jsonpath + base64 pipeline.",
        task: "Which command gets you there in one step?",
        options: [
          "kubectl get secret <name> -o yaml (still shows raw base64 — needs manual decoding)",
          "kubectl describe secret <name>",
          "kubectl exec into a Pod mounting the token and cat the projected file",
          "kubectl create token <sa-name> (mints an unrelated new token, not this Secret's value)",
        ],
        answer: 1,
        explain: "`kubectl describe secret` special-cases a few known Secret types for readability — for `kubernetes.io/service-account-token` it prints `token`, `ca.crt`, and `namespace` already decoded, unlike `-o yaml` which always shows raw base64 regardless of type.",
      },
      {
        id: "deploy-sa-resources",
        type: "command",
        rows: 12,
        title: "Combine resources and a ServiceAccount in one Deployment",
        scenario: "Deployment `worker-app` runs 3 replicas of image `httpd`, with its container named `worker-app`. It must run under ServiceAccount `deploy-bot`, with a memory request of `20Mi` and a memory limit of `50Mi`.",
        task: "Paste the container `resources:` block plus the `serviceAccountName:` field (YAML) that satisfies this.",
        placeholder: "spec:\n  serviceAccountName: ...\n  containers:\n    - name: worker-app\n      resources:\n        requests: ...\n        limits: ...",
        matchMode: "all",
        accept: ["memory:\\s*[\"']?20Mi", "memory:\\s*[\"']?50Mi", "serviceAccountName:\\s*deploy-bot"],
        hint: "`serviceAccountName` sits directly under the Pod template's `spec:`, as a sibling of `containers:` — not inside any one container.",
        solution:
          "spec:\n  serviceAccountName: deploy-bot\n  containers:\n    - name: worker-app\n      image: httpd\n      resources:\n        requests:\n          memory: \"20Mi\"\n        limits:\n          memory: \"50Mi\"",
      },
    ],
  });
})();
