/* Domain 5 — Services and Networking (20%) */
(function () {
  window.CKAD_DOMAINS = window.CKAD_DOMAINS || [];

  window.CKAD_DOMAINS.push({
    id: "services-networking",
    title: "Services and Networking",
    weight: 20,
    blurb: "Exposing and troubleshooting applications through Services, DNS, NetworkPolicies, and Ingress.",

    topics: [
      {
        id: "services",
        title: "Provide and troubleshoot access via Services",
        html: `
          <p>A <b>Service</b> is a stable virtual IP/DNS name in front of a dynamic set of Pods, selected by label. Pods come and go; the Service's identity doesn't.</p>
          <h4>Service types</h4>
          <ul>
            <li><code class="inline">ClusterIP</code> (default) — reachable only inside the cluster.</li>
            <li><code class="inline">NodePort</code> — additionally opens a port (30000-32767) on every node, forwarding to the ClusterIP.</li>
            <li><code class="inline">LoadBalancer</code> — provisions an external cloud load balancer in front of the NodePort (needs cloud-controller support).</li>
            <li><code class="inline">ExternalName</code> — a DNS CNAME alias to an external name, no proxying/selector involved.</li>
          </ul>
          <pre class="code-block">apiVersion: v1
kind: Service
metadata:
  name: web
spec:
  type: ClusterIP
  selector:
    app: web
  ports:
    - port: 80          # the Service's own port
      targetPort: 8080   # the container port it forwards to</pre>
          <pre class="code-block">kubectl expose deployment web --port=80 --target-port=8080
kubectl get endpoints web        # confirms which Pod IPs actually got matched
kubectl get endpointslices
kubectl run nginx --image=nginx --port=80 --expose     # creates the Pod AND a matching Service in one shot
kubectl patch svc web -p '{"spec":{"type":"NodePort"}}' # flip an existing Service's type without recreating it</pre>
          <h4>DNS &amp; service discovery</h4>
          <p>CoreDNS gives every Service a name of the form <code class="inline">&lt;service&gt;.&lt;namespace&gt;.svc.cluster.local</code> — Pods in the same namespace can just use <code class="inline">&lt;service&gt;</code>. A <b>headless Service</b> (<code class="inline">clusterIP: None</code>) skips load-balancing and returns each backing Pod's IP directly via DNS — used by StatefulSets for stable per-Pod addressing.</p>
          <h4>Troubleshooting checklist</h4>
          <ol>
            <li><code class="inline">kubectl get endpoints &lt;svc&gt;</code> — empty means the Service's <code class="inline">selector</code> doesn't match any Pod's labels (the #1 cause of "Service not working").</li>
            <li>Confirm <code class="inline">targetPort</code> matches the container's actual listening port.</li>
            <li><code class="inline">kubectl run tmp --rm -it --image=busybox -- sh</code> then <code class="inline">wget -O- svc-name</code> from inside the cluster to isolate DNS/routing vs. app-level failure.</li>
            <li>Check readinessProbe status — a Pod that's Running but not Ready is excluded from Endpoints entirely.</li>
          </ol>
        `,
        docs: [
          { label: "Service", url: "https://kubernetes.io/docs/concepts/services-networking/service/" },
          { label: "DNS for Services and Pods", url: "https://kubernetes.io/docs/concepts/services-networking/dns-pod-service/" },
        ],
      },
      {
        id: "network-policies",
        title: "NetworkPolicies",
        html: `
          <p>By default, all Pods can reach all other Pods — flat, fully-open networking. A <b>NetworkPolicy</b> restricts that, but only if the cluster's CNI plugin actually enforces NetworkPolicies (not all do — e.g. plain flannel doesn't, Calico/Cilium/Weave do).</p>
          <p>NetworkPolicies are <b>additive and deny-by-default once selected</b>: as soon as any policy selects a Pod for a given direction (Ingress/Egress), all traffic in that direction is denied except what's explicitly allowed by some policy's rules. Pods not selected by any policy remain fully open.</p>
          <pre class="code-block">apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: allow-from-frontend
  namespace: backend
spec:
  podSelector:
    matchLabels: { app: api }
  policyTypes: ["Ingress"]
  ingress:
    - from:
        - podSelector: { matchLabels: { app: frontend } }
          namespaceSelector: { matchLabels: { name: frontend-ns } }
      ports:
        - protocol: TCP
          port: 8080</pre>
          <ul>
            <li><code class="inline">podSelector: {}</code> (empty) selects <b>all</b> Pods in the namespace.</li>
            <li>Omitting <code class="inline">ingress</code>/<code class="inline">egress</code> entirely while listing that type in <code class="inline">policyTypes</code> means "deny all" in that direction.</li>
            <li><code class="inline">from</code>/<code class="inline">to</code> entries can combine <code class="inline">podSelector</code>, <code class="inline">namespaceSelector</code>, and <code class="inline">ipBlock</code> — combining both selectors in one entry is an AND, separate list entries are OR'd.</li>
            <li>Default-deny-all template (common exam task):</li>
          </ul>
          <pre class="code-block">apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: default-deny-all
spec:
  podSelector: {}
  policyTypes: ["Ingress", "Egress"]</pre>
          <div class="callout warn">A frequent exam trap: writing a NetworkPolicy on a cluster whose CNI doesn't enforce them — the object is accepted by the API but has zero actual effect. On the real exam, assume the provided CNI does enforce policies unless told otherwise.</div>
        `,
        docs: [
          { label: "Network Policies", url: "https://kubernetes.io/docs/concepts/services-networking/network-policies/" },
        ],
      },
      {
        id: "ingress",
        title: "Use Ingress rules to expose applications",
        html: `
          <p>An <b>Ingress</b> is an HTTP(S)-aware routing layer in front of Services — host/path-based routing, TLS termination, all through one external entry point, instead of one LoadBalancer per Service. It requires an <b>Ingress Controller</b> (e.g. ingress-nginx, Traefik) actually running in the cluster; the Ingress object alone does nothing.</p>
          <pre class="code-block">apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: shop-ingress
  annotations:
    nginx.ingress.kubernetes.io/rewrite-target: /
spec:
  ingressClassName: nginx
  rules:
    - host: shop.example.com
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: web
                port:
                  number: 80
          - path: /api
            pathType: Prefix
            backend:
              service:
                name: api
                port:
                  number: 8080
  tls:
    - hosts: ["shop.example.com"]
      secretName: shop-tls</pre>
          <h4>Key fields</h4>
          <ul>
            <li><code class="inline">ingressClassName</code> — picks which Ingress Controller handles this object (a cluster can run several).</li>
            <li><code class="inline">pathType</code>: <code class="inline">Exact</code>, <code class="inline">Prefix</code>, or <code class="inline">ImplementationSpecific</code>.</li>
            <li><code class="inline">tls[].secretName</code> — references a <code class="inline">kubernetes.io/tls</code> Secret for TLS termination at the controller.</li>
            <li>Controller-specific behavior (rewrites, auth, rate limiting) is configured via <b>annotations</b>, since the core Ingress API is deliberately minimal.</li>
          </ul>
          <pre class="code-block">kubectl create ingress shop-ingress --rule="shop.example.com/=web:80" --class=nginx
kubectl get ingress
kubectl describe ingress shop-ingress   # shows resolved backends and any controller events</pre>
          <div class="callout">If an Ingress "does nothing," first check whether an Ingress Controller is even deployed (<code class="inline">kubectl get pods -A | grep ingress</code>) before assuming the rule is wrong.</div>
        `,
        docs: [
          { label: "Ingress", url: "https://kubernetes.io/docs/concepts/services-networking/ingress/" },
          { label: "Ingress Controllers", url: "https://kubernetes.io/docs/concepts/services-networking/ingress-controllers/" },
        ],
      },
    ],

    quiz: [
      {
        q: "`kubectl get endpoints web` returns an empty list even though matching Pods appear Running. What's the most likely cause?",
        options: [
          "The Service type is ClusterIP",
          "The Service's selector doesn't match the Pods' labels, or the Pods aren't Ready",
          "The namespace doesn't have a NetworkPolicy",
          "DNS isn't installed in the cluster",
        ],
        answer: 1,
        explain: "Empty Endpoints almost always means a label-selector mismatch, or the matched Pods are Running but failing readiness (which excludes them from Endpoints too).",
      },
      {
        q: "Which Service type opens a port in the 30000-32767 range on every node?",
        options: ["ClusterIP", "NodePort", "ExternalName", "Headless"],
        answer: 1,
        explain: "NodePort reserves a cluster-wide port on every node that forwards to the Service's ClusterIP.",
      },
      {
        q: "From inside the same namespace, what's the shortest DNS name to reach a Service called `api`?",
        options: ["api.svc.cluster.local", "api", "api.default.pod.cluster.local", "svc-api.cluster.local"],
        answer: 1,
        explain: "Within the same namespace, the short name alone resolves via the pod's default DNS search path; the fully qualified form is api.<namespace>.svc.cluster.local.",
      },
      {
        q: "What makes a Service 'headless'?",
        options: [
          "It has no selector at all",
          "clusterIP: None — DNS returns individual Pod IPs instead of a load-balanced virtual IP",
          "It only supports NodePort",
          "It has no ports defined",
        ],
        answer: 1,
        explain: "Setting clusterIP: None skips virtual-IP load balancing; DNS lookups return the individual backing Pod IPs directly — used heavily by StatefulSets.",
      },
      {
        q: "A NetworkPolicy selects Pods with `app: api` and lists `policyTypes: [\"Ingress\"]` with one `ingress` rule allowing traffic from `app: frontend`. What happens to traffic from a Pod labeled `app: batch-job` trying to reach `app: api`?",
        options: [
          "Allowed — NetworkPolicies only restrict egress by default",
          "Denied — once a Pod is selected for Ingress by any policy, only explicitly allowed traffic gets through",
          "Allowed, but logged",
          "It depends on the Service type",
        ],
        answer: 1,
        explain: "As soon as any NetworkPolicy selects a Pod for a direction, that direction becomes deny-by-default except for what's explicitly permitted — traffic from an unlisted source is blocked.",
      },
      {
        q: "A NetworkPolicy YAML is applied successfully (`kubectl get networkpolicy` shows it) but traffic is not actually being restricted at all. What's the most likely explanation?",
        options: [
          "The policy needs a matching Ingress object",
          "The cluster's CNI plugin doesn't implement NetworkPolicy enforcement",
          "NetworkPolicies only take effect after a node reboot",
          "The policy is missing a Service reference",
        ],
        answer: 1,
        explain: "NetworkPolicy objects are just API data; enforcement depends entirely on the CNI plugin implementing them (e.g. Calico, Cilium). Some CNIs (like basic flannel) accept but ignore them.",
      },
      {
        q: "Which object is required in the cluster for an Ingress resource to actually route any traffic?",
        options: ["A LoadBalancer Service", "An Ingress Controller", "A NetworkPolicy", "A StorageClass"],
        answer: 1,
        explain: "The Ingress object is just routing configuration; an Ingress Controller (ingress-nginx, Traefik, etc.) must be running to read and act on it.",
      },
      {
        q: "In an Ingress rule, what does `pathType: Prefix` with `path: /api` match?",
        options: [
          "Only the exact literal path /api",
          "/api and any sub-path like /api/users, matched on element boundaries",
          "Every path in the cluster",
          "Only requests with a query string",
        ],
        answer: 1,
        explain: "Prefix matching is done on URL path element boundaries, so /api matches /api, /api/, and /api/users, but not /apiextra.",
      },
      {
        q: "Where do you configure controller-specific Ingress behavior, like rewriting the request path or setting connection timeouts?",
        options: ["spec.rules[].http.paths[].backend", "metadata.annotations", "spec.tls", "spec.defaultBackend only"],
        answer: 1,
        explain: "The core Ingress API is intentionally minimal; controller-specific features are almost always configured via annotations (e.g. nginx.ingress.kubernetes.io/*).",
      },
      {
        q: "`kubectl run nginx --image=nginx --port=80 --expose` is run against an empty namespace. What gets created?",
        options: [
          "Just the Pod — --expose is ignored without a Deployment",
          "The Pod, plus a matching ClusterIP Service in the same step",
          "The Pod, plus an Ingress",
          "Two Pods for redundancy",
        ],
        answer: 1,
        explain: "`--expose` on `kubectl run` is a shortcut that also creates a Service selecting that Pod's labels on the given port — handy for quick one-off testing.",
      },
      {
        q: "`kubectl patch svc web -p '{\"spec\":{\"type\":\"NodePort\"}}'` converts an existing ClusterIP Service to NodePort. What happens to its original ClusterIP?",
        options: [
          "It's removed — NodePort replaces ClusterIP entirely",
          "It's kept — NodePort is additive: the Service stays reachable via its ClusterIP internally, plus a new node port externally",
          "A brand-new Service object must be created instead",
          "The Service becomes headless",
        ],
        answer: 1,
        explain: "NodePort Services still get a ClusterIP under the hood; the node port is simply an additional external entry point layered on top.",
      },
      {
        q: "NetworkPolicy `access-nginx` selects Pods labeled `app: nginx` for Ingress, only allowing traffic from Pods labeled `access: granted`. An unlabeled temporary busybox Pod in the same namespace runs `wget nginx:80`. What happens?",
        options: [
          "Allowed — same-namespace traffic is always exempt from NetworkPolicy",
          "Denied — the busybox Pod doesn't carry the required `access: granted` label",
          "Allowed — NetworkPolicies never apply to ClusterIP Services",
          "Denied, but only because it's missing a Service of its own",
        ],
        answer: 1,
        explain: "Once a NetworkPolicy selects `app: nginx` Pods for Ingress, only traffic matching an allow-rule gets through — an unlabeled Pod matches none of the `from` selectors, so it's blocked, same-namespace or not.",
      },
      {
        q: "Service `orders-svc` has `selector: { app: orders-deployment }`, but the Deployment named `orders-deployment` actually labels its Pods `app: orders`. What's going wrong?",
        options: [
          "Nothing — Services match on Deployment names automatically",
          "The selector doesn't match any Pod's real labels, so Endpoints stays empty and every request times out",
          "The Service needs a `targetPort` to fix this",
          "This only breaks NodePort Services, not ClusterIP",
        ],
        answer: 1,
        explain: "A Service selector matches against Pod labels only — a Deployment's own metadata.name has no bearing on it. Mixing up 'the Deployment's name' with 'the label the Deployment puts on its Pods' is one of the most common real-world causes of a Service with no Endpoints.",
      },
      {
        q: "Which field lets you request a specific external node port number (instead of a random one from the default range) when a Service's type is NodePort?",
        options: ["spec.ports[].port", "spec.ports[].targetPort", "spec.ports[].nodePort", "spec.clusterIP"],
        answer: 2,
        explain: "`nodePort` on a ports entry pins the externally-reachable port on every node; if omitted, Kubernetes assigns one automatically from the configured NodePort range (default 30000-32767).",
      },
    ],

    exercises: [
      {
        id: "expose-deployment",
        type: "command",
        title: "Expose a Deployment",
        scenario: "Deployment `web` runs containers listening on port `8080`. You need a ClusterIP Service named `web` exposing port `80` and forwarding to `8080`.",
        task: "Type the imperative kubectl command to create this Service from the existing Deployment.",
        placeholder: "kubectl expose ...",
        accept: [
          "^kubectl\\s+expose\\s+deployment\\s+web\\s+--port=80\\s+--target-port=8080$",
          "^kubectl\\s+expose\\s+deployment/web\\s+--port=80\\s+--target-port=8080$",
          "^kubectl\\s+expose\\s+deploy(ment)?\\s+web\\s+--port=80\\s+--target-port=8080(\\s+--name=web)?$",
        ],
        hint: "`kubectl expose deployment <name> --port=<service-port> --target-port=<container-port>` — ClusterIP is the default type, so no --type flag is needed.",
        solution: "kubectl expose deployment web --port=80 --target-port=8080",
      },
      {
        id: "endpoints-debug",
        type: "mc",
        title: "Debug a silent Service",
        scenario: "A Service `api` with selector `app: api` returns connection refused for every request. `kubectl get pods -l app=api` shows three Pods, all `Running`, all `1/1 Ready`. `kubectl get endpoints api` shows `<none>`.",
        task: "Given Endpoints is empty despite Ready Pods matching that label, what's the most likely root cause?",
        options: [
          "The Service's `selector` doesn't actually match the Pods' labels (e.g. a typo, or matching a different key)",
          "The cluster has no CoreDNS",
          "The Pods need a readinessProbe added",
          "NodePort services can't have Endpoints",
        ],
        answer: 0,
        explain: "Since the Pods are genuinely Ready and labeled app=api, but Endpoints is still empty, the Service's own selector spec must not be matching them exactly as configured — checking `kubectl get svc api -o yaml` to compare the selector against the Pods' actual labels is the next step.",
      },
      {
        id: "default-deny",
        type: "mc",
        title: "Default-deny NetworkPolicy",
        scenario: "You want to lock down namespace `backend` so that, by default, no Pod can send or receive any traffic unless a separate NetworkPolicy explicitly allows it.",
        task: "Which NetworkPolicy spec achieves this baseline?",
        options: [
          "podSelector: {} with policyTypes: [\"Ingress\", \"Egress\"] and no ingress/egress rules listed",
          "podSelector: { matchLabels: { app: all } } with an empty ingress rule",
          "A NetworkPolicy is not required — Kubernetes denies all traffic by default",
          "podSelector: {} with policyTypes: [\"Ingress\"] only",
        ],
        answer: 0,
        explain: "An empty podSelector selects every Pod in the namespace; listing both policyTypes with no rules under either means both directions default to deny-all — the standard 'default-deny-all' pattern.",
      },
      {
        id: "ingress-create",
        type: "command",
        title: "Create a basic Ingress",
        scenario: "You need an Ingress named `blog-ingress`, using ingress class `nginx`, routing host `blog.example.com` path `/` to Service `blog` on port `80`.",
        task: "Type the imperative kubectl command to create this Ingress.",
        placeholder: "kubectl create ingress ...",
        accept: [
          "^kubectl\\s+create\\s+ingress\\s+blog-ingress\\s+--class=nginx\\s+--rule=[\"']?blog\\.example\\.com/=blog:80[\"']?$",
          "^kubectl\\s+create\\s+ingress\\s+blog-ingress\\s+--rule=[\"']?blog\\.example\\.com/=blog:80[\"']?\\s+--class=nginx$",
        ],
        hint: "`kubectl create ingress <name> --class=<ingressClassName> --rule=\"host/path=service:port\"`.",
        solution: 'kubectl create ingress blog-ingress --class=nginx --rule="blog.example.com/=blog:80"',
      },
      {
        id: "run-and-expose",
        type: "command",
        title: "Create and expose a Pod in one step",
        scenario: "You need a quick one-off Pod named `nginx` (image `nginx`) with port 80, and a matching Service created at the same time — no separate `kubectl expose` call.",
        task: "Type the single imperative kubectl command that does both.",
        placeholder: "kubectl run nginx ...",
        matchMode: "all",
        accept: ["kubectl\\s+run\\s+nginx", "--image=nginx", "--port=80", "--expose"],
        hint: "`--expose` on `kubectl run` is the shortcut — it creates a Service targeting the new Pod's port in the same command.",
        solution: "kubectl run nginx --image=nginx --restart=Never --port=80 --expose",
      },
      {
        id: "nodeport-patch",
        type: "command",
        title: "Convert a Service to NodePort in place",
        scenario: "Service `nginx` currently exists as ClusterIP. You want to change its type to NodePort without deleting and recreating it.",
        task: "Type the kubectl command to patch the existing Service's type to NodePort.",
        placeholder: "kubectl patch svc ...",
        matchMode: "all",
        accept: ["kubectl\\s+patch\\s+(svc|service)\\s+nginx", "NodePort"],
        hint: "`kubectl patch svc <name> -p '{\"spec\":{\"type\":\"NodePort\"}}'` — a JSON merge patch targeting just the `type` field.",
        solution: 'kubectl patch svc nginx -p \'{"spec":{"type":"NodePort"}}\'',
      },
      {
        id: "netpol-access-granted",
        type: "command",
        rows: 10,
        title: "Write a label-based allow rule",
        scenario: "An nginx Deployment is exposed via a ClusterIP Service selecting `app: nginx`. You need a NetworkPolicy named `access-nginx` that only allows ingress traffic from Pods labeled `access: granted` — everything else to those Pods should be blocked.",
        task: "Paste the NetworkPolicy YAML (spec block is enough) that expresses this.",
        placeholder: "spec:\n  podSelector:\n    matchLabels: { app: nginx }\n  ingress:\n    - from: ...",
        matchMode: "all",
        accept: ["podSelector", "app:\\s*nginx", "ingress", "access:\\s*granted"],
        hint: "`spec.podSelector` picks the protected Pods (`app: nginx`); the `ingress[].from[].podSelector` picks who's allowed in (`access: granted`).",
        solution:
          "apiVersion: networking.k8s.io/v1\nkind: NetworkPolicy\nmetadata:\n  name: access-nginx\nspec:\n  podSelector:\n    matchLabels:\n      app: nginx\n  ingress:\n    - from:\n        - podSelector:\n            matchLabels:\n              access: granted",
      },
      {
        id: "dns-shortname-check",
        type: "mc",
        title: "Explain a DNS resolution",
        scenario: "From a temporary busybox Pod in the same namespace, `wget -O- foo:6262` succeeds and returns a web page — even though there's no container or Pod named `foo` anywhere in the cluster.",
        task: "What actually resolves the name `foo` here?",
        options: [
          "CoreDNS resolving `foo` as a Service name to that Service's ClusterIP",
          "An /etc/hosts entry the kubelet writes automatically",
          "The requesting Pod's own hostname aliasing",
          "iptables NAT rules keyed on the literal string 'foo'",
        ],
        answer: 0,
        explain: "`foo` is a Service name, not a Pod or container name — CoreDNS resolves it to the Service's ClusterIP, which then load-balances to one of its backing Pods.",
      },
      {
        id: "endpoints-check",
        type: "command",
        title: "Check a Service's Endpoints",
        scenario: "You need a quick sanity check on which Pod IPs Service `foo` is actually routing to.",
        task: "Type the kubectl command to show the Endpoints for Service `foo`.",
        placeholder: "kubectl get ...",
        accept: ["^kubectl\\s+get\\s+(endpoints|ep)\\s+foo$"],
        hint: "`kubectl get endpoints <service-name>` (or the short form `ep`) lists the Pod IP:port pairs currently backing that Service.",
        solution: "kubectl get endpoints foo",
      },
      {
        id: "selector-name-mixup",
        type: "mc",
        title: "Fix a Service that never had a chance",
        scenario: "Service `orders-svc` has `selector: { app: orders-deployment }`. The Pods actually created by Deployment `orders-deployment` carry the label `app: orders` — a Deployment's own object name and the labels on the Pods it creates are set completely independently. Every request to the Service times out.",
        task: "What's the fix?",
        options: [
          "Rename the Deployment to `orders`",
          "Edit the Service's selector to `app: orders` so it matches the Pods' actual labels",
          "Add a NetworkPolicy explicitly allowing traffic to the Service",
          "Restart the kubelet on every node",
        ],
        answer: 1,
        explain: "A Service only ever matches on its `selector` against Pod labels — it has no awareness of a Deployment's name at all. Here the selector was accidentally set to the Deployment's name instead of the label the Deployment actually stamps onto its Pods, so Endpoints stayed empty. Fixing the selector to match the real Pod label is the whole fix.",
      },
      {
        id: "nodeport-explicit-port",
        type: "command",
        title: "Request a specific NodePort number",
        scenario: "Service `web` is currently ClusterIP, listening on port 80. You need to convert it to NodePort, specifically requesting node port `30100` rather than letting Kubernetes assign one from the default range.",
        task: "Type the kubectl command to patch the Service to NodePort with that exact node port.",
        placeholder: "kubectl patch svc ...",
        matchMode: "all",
        accept: ["kubectl\\s+patch\\s+(svc|service)\\s+web", "NodePort", "30100"],
        hint: "The patch needs both `spec.type: NodePort` and a `nodePort` value under the matching entry in `spec.ports[]` — `kubectl edit svc web` works too if patch JSON gets unwieldy.",
        solution: 'kubectl patch svc web -p \'{"spec":{"type":"NodePort","ports":[{"port":80,"nodePort":30100}]}}\'',
      },
      {
        id: "netpol-egress-restrict",
        type: "command",
        rows: 12,
        title: "Restrict egress to one destination plus DNS",
        scenario: "Deployment `frontend`'s Pods (label `app: frontend`) currently have unrestricted outbound access. You need a NetworkPolicy named `np1` that lets them reach only Pods labeled `app: api`, plus DNS (port 53, UDP and TCP) — nothing else, no other outbound traffic at all.",
        task: "Paste the NetworkPolicy YAML (the `spec:` block is enough) that expresses this.",
        placeholder: "spec:\n  podSelector:\n    matchLabels: { app: frontend }\n  policyTypes: [\"Egress\"]\n  egress:\n    - to: ...\n    - ports: ...",
        matchMode: "all",
        accept: ["podSelector", "app:\\s*frontend", "egress", "app:\\s*api", "port:\\s*53"],
        hint: "Two separate `egress` list entries, OR'd together: one `to` rule scoped to `app: api` Pods (any port), and one `ports`-only rule for UDP/TCP 53 so DNS keeps working regardless of destination.",
        solution:
          "apiVersion: networking.k8s.io/v1\nkind: NetworkPolicy\nmetadata:\n  name: np1\nspec:\n  podSelector:\n    matchLabels:\n      app: frontend\n  policyTypes: [\"Egress\"]\n  egress:\n    - to:\n        - podSelector:\n            matchLabels:\n              app: api\n    - ports:\n        - protocol: UDP\n          port: 53\n        - protocol: TCP\n          port: 53",
      },
    ],
  });
})();
