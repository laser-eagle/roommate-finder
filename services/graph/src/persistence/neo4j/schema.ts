export default `
CREATE CONSTRAINT graph_resource_key IF NOT EXISTS FOR (n:GraphResource) REQUIRE n.key IS UNIQUE;
CREATE CONSTRAINT graph_owns_source IF NOT EXISTS FOR ()-[r:owns]-() REQUIRE r.source IS UNIQUE;
CREATE CONSTRAINT graph_owned_by_source IF NOT EXISTS FOR ()-[r:owned_by]-() REQUIRE r.source IS UNIQUE;
`;
