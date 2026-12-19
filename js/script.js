
let allCategories = [];
let allProducts = [];
let selectedCategory = null;
let selectedSubcategory = null;

// Load categories and products from Supabase
async function loadStore() {
    const container = document.getElementById("category-grid");

    container.textContent = "Loading collections...";

    try {
        const { data: categories, error: categoryError } =
            await supabaseClient
                .from("categories")
                .select("*")
                .eq("is_active", true)
                .order("name");

        if (categoryError) throw categoryError;

        allCategories = categories || [];

        const { data: products, error: productError } =
            await supabaseClient
                .from("products")
                .select("*");

        if (productError) throw productError;

        allProducts = products || [];

        populateCategoryFilter();
        showCategories();

    } catch (error) {
        console.error("Store loading error:", error);
        container.textContent = "Could not load the store. Please try again.";
    }
}

// Create image elements
function createImage(url, alt, className) {
    const image = document.createElement("img");

    image.src = url || "images/placeholder.svg";
    image.alt = alt;
    image.className = className;

    image.onerror = function () {
        this.src = "images/placeholder.svg";
    };

    return image;
}

// Populate main category filter
function populateCategoryFilter() {
    const filter = document.getElementById("category-filter");

    filter.innerHTML = '<option value="">All Categories</option>';

    const mainCategories = allCategories.filter(
        category => category.parent_id === null
    );

    mainCategories.forEach(category => {
        const option = document.createElement("option");
        option.value = category.id;
        option.textContent = category.name;
        filter.appendChild(option);
    });
}

// Update subcategory filter
function updateSubcategoryFilter(categoryId) {
    const filter = document.getElementById("subcategory-filter");

    filter.innerHTML = '<option value="">All Subcategories</option>';

    if (!categoryId) {
        filter.disabled = true;
        return;
    }

    const subcategories = allCategories.filter(
        category => Number(category.parent_id) === Number(categoryId)
    );

    subcategories.forEach(subcategory => {
        const option = document.createElement("option");
        option.value = subcategory.id;
        option.textContent = subcategory.name;
        filter.appendChild(option);
    });

    filter.disabled = false;
}

// Display main categories
function showCategories() {
    document.querySelector(".category-section").hidden = false;
    document.getElementById("subcategory-section").hidden = true;

    const grid = document.getElementById("category-grid");
    const productsContainer = document.getElementById("product-container");

    grid.innerHTML = "";
    productsContainer.innerHTML = "";

    selectedCategory = null;
    selectedSubcategory = null;

    document.getElementById("back-button").hidden = true;

    const mainCategories = allCategories.filter(
        category => category.parent_id === null
    );

    if (mainCategories.length === 0) {
        grid.textContent = "No categories available yet.";
        return;
    }

    mainCategories.forEach(category => {
        const card = document.createElement("button");
        card.className = "category-card";

        const image = createImage(
            category.image_url,
            category.name,
            "category-image"
        );

        const name = document.createElement("span");
        name.textContent = category.name;

        card.append(image, name);

        card.addEventListener("click", () => {
            showSubcategories(category);
        });

        grid.appendChild(card);
    });
}

// Display subcategories
function showSubcategories(category) {
    selectedCategory = category;
    selectedSubcategory = null;

    document.querySelector(".category-section").hidden = true;

    const section = document.getElementById("subcategory-section");
    const heading = document.getElementById("subcategory-heading");
    const grid = document.getElementById("subcategory-grid");

    section.hidden = false;
    grid.hidden = false;
    grid.innerHTML = "";

    heading.textContent = category.name;

    document.getElementById("product-container").innerHTML = "";
    document.getElementById("back-button").hidden = false;

    const subcategories = allCategories.filter(
        item => Number(item.parent_id) === Number(category.id)
    );

    if (subcategories.length === 0) {
        grid.textContent = "No subcategories available yet.";
        return;
    }

    subcategories.forEach(subcategory => {
        const card = document.createElement("button");
        card.className = "subcategory-card";

        const image = createImage(
            subcategory.image_url,
            subcategory.name,
            "subcategory-image"
        );

        const name = document.createElement("span");
        name.textContent = subcategory.name;

        card.append(image, name);

        card.addEventListener("click", () => {
            showProducts(subcategory);
        });

        grid.appendChild(card);
    });
}

// Display products inside a subcategory
function showProducts(subcategory) {
    selectedSubcategory = subcategory;

    document.getElementById("subcategory-grid").hidden = true;
    document.getElementById("subcategory-heading").textContent =
        subcategory.name;

    document.getElementById("back-button").hidden = false;

    const products = allProducts.filter(
        product => Number(product.category_id) === Number(subcategory.id)
    );

    displayProducts(products);
}

// Display product cards
function displayProducts(products) {
    const container = document.getElementById("product-container");

    container.innerHTML = "";

    if (!products || products.length === 0) {
        container.textContent = "No products found in this collection yet.";
        return;
    }

    products.forEach(product => {
        const card = document.createElement("div");
        card.className = "product-card";

        const image = createImage(
            product.image_url,
            product.name,
            "product-image"
        );

        const name = document.createElement("h3");
        name.textContent = product.name;

        const description = document.createElement("p");
        description.textContent = product.description || "";

        const link = document.createElement("a");
        link.href = product.affiliate_link;
        link.textContent = "View Product";
        link.target = "_blank";
        link.rel = "sponsored nofollow noopener noreferrer";

        card.append(image, name, description, link);
        container.appendChild(card);
    });
}

// Search, filter and sort products
function applyProductControls() {
    const searchText = document.getElementById("search-input")
        .value.toLowerCase().trim();

    const categoryId = document.getElementById("category-filter").value;
    const subcategoryId = document.getElementById("subcategory-filter").value;
    const sortValue = document.getElementById("sort-filter").value;

    const clearButton = document.getElementById("clear-search");

    clearButton.hidden = !searchText;

    const hasFilters = searchText || categoryId || subcategoryId;

    if (!hasFilters) {
        showCategories();
        return;
    }

    document.querySelector(".category-section").hidden = true;
    document.getElementById("subcategory-section").hidden = true;
    document.getElementById("back-button").hidden = false;

    let results = allProducts.filter(product => {
        const category = allCategories.find(
            item => Number(item.id) === Number(product.category_id)
        );

        const parent = category
            ? allCategories.find(
                item => Number(item.id) === Number(category.parent_id)
            )
            : null;

        const matchesSearch =
            !searchText ||
            (product.name || "").toLowerCase().includes(searchText) ||
            (product.description || "").toLowerCase().includes(searchText) ||
            (category?.name || "").toLowerCase().includes(searchText) ||
            (parent?.name || "").toLowerCase().includes(searchText);

        const matchesCategory =
            !categoryId ||
            Number(parent?.id) === Number(categoryId);

        const matchesSubcategory =
            !subcategoryId ||
            Number(product.category_id) === Number(subcategoryId);

        return matchesSearch && matchesCategory && matchesSubcategory;
    });

    // Sorting
    if (sortValue === "newest") {
        results.sort((a, b) =>
            new Date(b.created_at || 0) - new Date(a.created_at || 0)
        );
    } else if (sortValue === "oldest") {
        results.sort((a, b) =>
            new Date(a.created_at || 0) - new Date(b.created_at || 0)
        );
    } else if (sortValue === "az") {
        results.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortValue === "za") {
        results.sort((a, b) => b.name.localeCompare(a.name));
    }

    const container = document.getElementById("product-container");
    container.innerHTML = "";

    const heading = document.createElement("h2");
    heading.className = "search-results-heading";
    heading.textContent = `Products Found (${results.length})`;

    container.appendChild(heading);

    displayProducts(results);
}

// Clear search and filters
function clearStoreFilters() {
    document.getElementById("search-input").value = "";
    document.getElementById("category-filter").value = "";
    document.getElementById("subcategory-filter").value = "";
    document.getElementById("subcategory-filter").disabled = true;

    document.getElementById("sort-filter").value = "newest";

    document.getElementById("clear-search").hidden = true;

    showCategories();
}

// Back button navigation
document.getElementById("back-button")
    .addEventListener("click", function () {

        const searchText = document.getElementById("search-input").value;
        const categoryFilter = document.getElementById("category-filter").value;
        const subcategoryFilter = document.getElementById("subcategory-filter").value;

        // Return from search/filter results to normal browsing
        if (searchText || categoryFilter || subcategoryFilter) {
            clearStoreFilters();
            return;
        }

        // Return from products to subcategories
        if (selectedSubcategory) {
            showSubcategories(selectedCategory);
        } else {
            // Return from subcategories to main categories
            showCategories();
        }
    });

// Search input
document.getElementById("search-input")
    .addEventListener("input", applyProductControls);

// Clear search button
document.getElementById("clear-search")
    .addEventListener("click", clearStoreFilters);

// Main category filter
document.getElementById("category-filter")
    .addEventListener("change", function () {
        updateSubcategoryFilter(this.value);
        applyProductControls();
    });

// Subcategory filter
document.getElementById("subcategory-filter")
    .addEventListener("change", applyProductControls);

// Sort filter
document.getElementById("sort-filter")
    .addEventListener("change", applyProductControls);

// Start the store
loadStore();

