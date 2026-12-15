// A vendor catalog service is distinct from the UCP shopping protocol.
const service = 'com.eurocompliancestudio.woocommerce';
const version = '2026-08-25';
const schema = 'https://eurocompliancestudio.com/schemas/woocommerce-products.json';
const spec = 'https://developer.woocommerce.com/docs/apis/store-api/resources-endpoints/products/';

export const wooProducts = {
  $schema:'https://json-schema.org/draft/2020-12/schema', $id:schema,
  title:'WooCommerce Store API public product collection', type:'array',
  description:'GET /products on the advertised service. The store controls visibility and pagination.',
  items:{type:'object',required:['id','name','permalink'],properties:{
    id:{type:'integer',minimum:1},name:{type:'string'},permalink:{type:'string',format:'uri'},
    is_password_protected:{type:'boolean'},prices:{type:'object'},
  }},
};

export function wooProfile(origin) {
  return {ucp:{
    version, payment_handlers:{},
    services:{[service]:[{version,spec,transport:'rest',endpoint:origin+'/wp-json/wc/store/v1'}]},
    capabilities:{[service+'.catalog']:[{version,spec,schema}]},
  },keys:[]};
}

// Each link identifies one request contract consumed by the corresponding MCP tool.
const contract = (slug,title,tool,properties,requirement) => ({
  $schema:wooProducts.$schema, $id:'https://eurocompliancestudio.com/schemas/'+slug+'.json',
  title, description:'Input for the '+tool+' MCP tool.', type:'object',properties,
  additionalProperties:false,...requirement,
});
const input = {type:'string',minLength:1};
export const publicSchemas = new Map([
  wooProducts,
  contract('einvoice-validate','Invoice XML review','validate_einvoice_xml',{xml:input},{required:['xml']}),
  contract('eudr-repair','EUDR geometry repair','repair_eudr_geojson',{input,geojson:{type:'object'}},
    {oneOf:[{required:['input']},{required:['geojson']}]}),
  contract('ucp-audit','UCP discovery audit','ucp_commerce_audit',
    {url:{...input,format:'uri',pattern:'^https?://'}},{required:['url']}),
].map(doc=>[new URL(doc.$id).pathname,doc]));
