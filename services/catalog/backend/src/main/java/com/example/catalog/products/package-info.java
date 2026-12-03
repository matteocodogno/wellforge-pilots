// Product catalog module: owns the `products` table and exposes product search through
// products.api. Spring Modulith's @ApplicationModule is a Java package annotation, so this
// MUST be a .java file even in a pure Kotlin project.
@ApplicationModule(displayName = "Products")
package com.example.catalog.products;

import org.springframework.modulith.ApplicationModule;
