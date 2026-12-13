"""Read a bounded snapshot of the local ownership projection for the developer panel."""
from http.client import HTTPConnection, HTTPException
import json
import os
from urllib.parse import parse_qsl


# Choose stable account keys first, then fill the profile budget with their neighbors first.
QUERY = """
CALL () {
  MATCH (a:GraphResource:Account) WHERE a.key STARTS WITH 'Account/'
  WITH a ORDER BY a.key LIMIT $accounts
  RETURN collect(a) AS accounts
}
CALL (accounts) {
  UNWIND accounts AS a
  MATCH (a)-[:owns]->(p:GraphResource:Profile)
  WITH DISTINCT p ORDER BY p.key LIMIT $profiles
  RETURN collect(p) AS linked
}
CALL (linked) {
  MATCH (p:GraphResource:Profile)
  WHERE size(linked) < $profiles AND p.key STARTS WITH 'Profile/' AND NOT p IN linked
  WITH p ORDER BY p.key LIMIT $profiles
  RETURN collect(p) AS additional
}
WITH accounts + (linked + additional)[..$profiles] AS nodes
CALL (nodes) {
  UNWIND nodes AS n
  MATCH (n)-[r:owns|owned_by]->(m:GraphResource) WHERE m IN nodes
  WITH n, r, m ORDER BY n.key, type(r), m.key
  RETURN collect({source:n.key, type:type(r), target:m.key}) AS edges
}
RETURN [n IN nodes | {key:n.key, kind:n.kind, id:n.id}] AS nodes, edges
"""


def snapshot(host, query):
    limits = {"accounts": 10, "profiles": 10}
    try:
        params = parse_qsl(query, keep_blank_values=True, strict_parsing=True, max_num_fields=2)
        if len(dict(params)) != len(params):
            raise ValueError
        for name, raw in params:
            if (name not in limits or len(raw) > 3 or not raw.isascii() or not raw.isdecimal()
                    or int(raw) > 100):
                raise ValueError
            limits[name] = int(raw)
    except ValueError:
        return 400, {"error": "Use one integer from 0 to 100 for each node limit."}

    conn = HTTPConnection(host, int(os.environ.get("DEVELOPER_NEO4J_HTTP_PORT", "7474")), timeout=4)
    try:
        body = json.dumps({"statement": QUERY, "parameters": limits, "accessMode": "Read"})
        conn.request("POST", "/db/neo4j/query/v2", body, {"Content-Type": "application/json", "Accept": "application/json"})
        response = conn.getresponse()
        if response.status == 202:
            result = json.load(response)
            if not result.get("errors"):
                nodes, edges = result["data"]["values"][0]
                return 200, {"nodes": nodes, "edges": edges}
    except (OSError, HTTPException, ValueError, KeyError, IndexError, TypeError):
        pass
    finally:
        conn.close()
    return 503, {"error": "The local Neo4j graph is unavailable."}
