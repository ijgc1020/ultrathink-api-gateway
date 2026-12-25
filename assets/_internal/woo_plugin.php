<?php
/**
 * Plugin Name: Ultrathink Google UCP Catalog Discovery
 * Plugin URI: https://eurocompliancestudio.com/woocommerce-ucp-generator
 * Description: Publishes up to 50 visible product links, a UCP catalog profile, llms.txt and agents.md. No checkout or payment handler. Requires pretty permalinks and a public HTTPS store.
 * Version: 1.2.0
 * Author: Ultrathink Labs
 * License: MIT
 */
if (!defined('ABSPATH')) { exit; }

add_action('init', function () {
  $path = parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH);
  $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
  $catalog = $path === '/ultrathink/v1/products';
  if ((!$catalog && !in_array($path, ['/.well-known/ucp', '/llms.txt', '/agents.md'], true))
      || !in_array($method, ['GET','HEAD'], true) || !function_exists('wc_get_products')
      || !is_ssl() || is_user_logged_in() || '1' !== (string) get_option('blog_public', '1')
      || 'yes' === get_option('woocommerce_coming_soon', 'no')) { return; }

  $home = untrailingslashit(home_url());
  $base = $home . '/ultrathink/v1';
  if (!preg_match('~^https://[a-z0-9.-]+$~iD', $home) || !get_option('permalink_structure')) { return; }
  $plain = static function ($text) {
    $single = preg_replace('/[\x00-\x1f\x7f\s]+/u', ' ', wp_strip_all_tags((string) $text));
    return trim(str_replace(['[',']','#','<','>'], '', $single ?? ''));
  };
  $site = $plain(get_bloginfo('name'));
  header('Cache-Control: no-store');
  header('X-Content-Type-Options: nosniff');
  if ($path === '/.well-known/ucp') {
    header('Content-Type: application/json; charset=utf-8');
    header('Access-Control-Allow-Origin: *');
    $doc = json_decode('{"ucp":{"version":"2026-08-25","payment_handlers":{},"services":{"com.eurocompliancestudio.woocommerce":[{"version":"2026-08-25","spec":"https://eurocompliancestudio.com/woocommerce-ucp-generator#catalog-index","transport":"rest","endpoint":"https://store.example/ultrathink/v1"}]},"capabilities":{"com.eurocompliancestudio.woocommerce.catalog":[{"version":"2026-08-25","spec":"https://eurocompliancestudio.com/woocommerce-ucp-generator#catalog-index","schema":"https://eurocompliancestudio.com/schemas/woocommerce-index.json"}]}},"keys":[]}');
    $doc->ucp->services->{'com.eurocompliancestudio.woocommerce'}[0]->endpoint = $base;
    if ($method === 'GET') echo wp_json_encode($doc, JSON_UNESCAPED_SLASHES);
    exit;
  }

  if ($path === '/llms.txt' || $catalog) {
    header($catalog ? 'Content-Type: application/json; charset=utf-8' : 'Content-Type: text/plain; charset=utf-8');
    if ($catalog) header('Access-Control-Allow-Origin: *');
    $index = '# ' . $site . "\n\n> Public WooCommerce catalog. Check the storefront for availability.\n\n";
    $index .= "## Discovery\n- [Catalog profile](" . $home . "/.well-known/ucp)\n- [Products](" . $base . "/products)\n- [Agent notes](" . $home . "/agents.md)\n";
    $rows = [];
    try {
      $products = wc_get_products(['status'=>'publish','visibility'=>'visible','limit'=>50]);
      if (!is_array($products)) throw new RuntimeException();
      foreach ($products as $product) {
        if (!is_object($product)) throw new RuntimeException();
        $id = $product->get_id();
        if ('publish' !== get_post_status($id) || '' !== get_post_field('post_password', $id)
            || 'visible' !== $product->get_catalog_visibility() || !$product->is_visible()) continue;
        $url = get_permalink($id);
        if (!is_string($url) || strpos($url, $home . '/') !== 0 || preg_match('/[\s<>()]/', $url)) continue;
        $name = $plain($product->get_name());
        if ($name !== '') $rows[] = ['id'=>$id, 'name'=>$name, 'permalink'=>$url];
        if (count($rows) >= 50) break;
      }
      $json = $catalog ? wp_json_encode($rows, JSON_UNESCAPED_SLASHES) : null;
      if ($json === false) throw new RuntimeException();
    } catch (Throwable $error) {
      http_response_code(503);
      if ($method === 'GET') echo $catalog ? '{"error":"Catalog unavailable"}' : "Product listing temporarily unavailable.\n";
      exit;
    }
    if ($method === 'HEAD') exit;
    if ($catalog) { echo $json; exit; }
    echo $index;
    if ($rows) echo "\n## Public products\n";
    foreach ($rows as $row) echo '- [' . $row['name'] . '](' . $row['permalink'] . ")\n";
    exit;
  }
  header('Content-Type: text/markdown; charset=utf-8');
  if ($method === 'GET') {
    echo '# ' . $site . "\n\n- [Catalog profile](" . $home . "/.well-known/ucp)\n- [Product index](" . $home . "/llms.txt)\n\n";
    echo "Read-only product discovery. Consult the store's terms and robots.txt. This profile provides no checkout or payment service.\n";
  }
  exit;
}, 99);
