
// =====================================
// 1. ADMIN AUTHENTICATION
// =====================================

async function checkAdmin() {
    const { data: { user }, error } =
        await supabaseClient.auth.getUser();

    if (error || !user) {
        window.location.href = "admin.html";
        return false;
    }

    const { data: isAdmin, error: adminError } =
        await supabaseClient.rpc("is_admin");

    if (adminError || !isAdmin) {
        await supabaseClient.auth.signOut();
        window.location.href = "admin.html";
        return false;
    }

    return true;
}


// =====================================
// 2. SHARED VARIABLES & HELPERS
// =====================================

let selectedCategory = null;
let editingProduct = null;

let isAddingProduct = false;
let isSavingProduct = false;
let isAddingCategory = false;

const navigationLinks = document.querySelectorAll(
    ".sidebar nav a[data-section]"
);


// Extract the file path from a Supabase public image URL
function getStoragePathFromUrl(imageUrl) {
    if (!imageUrl) return null;

    try {
        const marker =
            "/storage/v1/object/public/store-images/";

        const index = imageUrl.indexOf(marker);

        if (index === -1) return null;

        const path = imageUrl
            .substring(index + marker.length)
            .split("?")[0];

        return decodeURIComponent(path);
    } catch (error) {
        console.error("Image path error:", error);
        return null;
    }
}


// Check whether an image is still being used elsewhere
async function isImageInUse(imageUrl, excludedProductId = null) {
    if (!imageUrl) return false;

    let productQuery = supabaseClient
        .from("products")
        .select("id")
        .eq("image_url", imageUrl);

    if (excludedProductId !== null) {
        productQuery = productQuery.neq(
            "id",
            excludedProductId
        );
    }

    const { data: products, error: productError } =
        await productQuery.limit(1);

    if (productError) {
        console.error("Image usage check error:", productError);
        return true;
    }

    if (products && products.length > 0) return true;

    const { data: categories, error: categoryError } =
        await supabaseClient
            .from("categories")
            .select("id")
            .eq("image_url", imageUrl)
            .limit(1);

    if (categoryError) {
        console.error("Category image check error:", categoryError);
        return true;
    }

    return categories && categories.length > 0;
}


// Remove an image only if no database record uses it
async function removeImageIfUnused(imageUrl, excludedProductId = null) {
    const imagePath = getStoragePathFromUrl(imageUrl);

    if (!imagePath) return;

    const inUse = await isImageInUse(
        imageUrl,
        excludedProductId
    );

    if (inUse) {
        console.log("Image retained because it is still in use.");
        return;
    }

    const { error } = await supabaseClient.storage
        .from("store-images")
        .remove([imagePath]);

    if (error) {
        console.error("Storage image deletion error:", error);
        throw error;
    }
}


// =====================================
// 3. SIDEBAR TAB SWITCHING
// =====================================

function showSection(sectionName, action = null) {

    document.querySelectorAll(".page-section").forEach(section => {
        section.hidden = true;
    });

    const target = document.getElementById(
        sectionName + "-section"
    );

    if (target) target.hidden = false;

    const manageView = document.getElementById(
        "manage-products-view"
    );

    const addView = document.getElementById(
        "add-product-view"
    );

    const editView = document.getElementById(
        "edit-product-view"
    );

    if (manageView) manageView.hidden = false;
    if (addView) addView.hidden = true;
    if (editView) editView.hidden = true;

    editingProduct = null;

    if (sectionName !== "products") {
        selectedCategory = null;
    }

    if (sectionName === "products") {

        const isAdding = action === "add-product";

        if (manageView) manageView.hidden = isAdding;
        if (addView) addView.hidden = !isAdding;

        loadProductCategories();
        setupProductFilters();

        if (!isAdding) {
            const selectedSection = document.getElementById(
                "selected-category-section"
            );

            if (selectedSection) selectedSection.hidden = true;

            displayProductCategories();
        }
    }

    navigationLinks.forEach(link => {
        const isActive =
            link.dataset.section === sectionName &&
            (action === "add-product"
                ? link.dataset.action === "add-product"
                : !link.dataset.action);

        link.classList.toggle("active", isActive);
    });

    if (sectionName === "categories") {
        loadCategories();
    }

    if (sectionName === "overview") {
        loadDashboardStats();
    }
}


navigationLinks.forEach(link => {
    link.addEventListener("click", event => {
        event.preventDefault();

        showSection(
            link.dataset.section,
            link.dataset.action || null
        );
    });
});


const addCategoryProductButton =
    document.getElementById("add-category-product");

if (addCategoryProductButton) {
    addCategoryProductButton.addEventListener("click", () => {
        showSection("products", "add-product");
    });
}


// =====================================
// 4. DASHBOARD STATISTICS
// =====================================

async function loadDashboardStats() {

    const { count: categoryCount, error: categoryError } =
        await supabaseClient
            .from("categories")
            .select("*", { count: "exact", head: true });

    const { count: productCount, error: productError } =
        await supabaseClient
            .from("products")
            .select("*", { count: "exact", head: true });

    const { count: subcategoryCount, error: subcategoryError } =
        await supabaseClient
            .from("categories")
            .select("*", { count: "exact", head: true })
            .not("parent_id", "is", null);

    if (!categoryError) {
        document.getElementById("category-count").textContent =
            categoryCount ?? 0;
    }

    if (!productError) {
        document.getElementById("product-count").textContent =
            productCount ?? 0;
    }

    if (!subcategoryError) {
        document.getElementById("subcategory-count").textContent =
            subcategoryCount ?? 0;
    }

    const { data: categoryImages, error: categoryImageError } =
        await supabaseClient.storage
            .from("store-images")
            .list("categories", { limit: 1000 });

    const { data: productImages, error: productImageError } =
        await supabaseClient.storage
            .from("store-images")
            .list("products", { limit: 1000 });

    if (!categoryImageError && !productImageError) {
        const categoryImageCount =
            (categoryImages || []).filter(file => file.id !== null).length;

        const productImageCount =
            (productImages || []).filter(file => file.id !== null).length;

        document.getElementById("image-count").textContent =
            categoryImageCount + productImageCount;
    } else {
        console.error(
            "Image count error:",
            categoryImageError || productImageError
        );
    }
}


// =====================================
// 5. CATEGORY MANAGEMENT
// =====================================

async function loadCategories() {
    const container = document.getElementById("categories-container");

    const { data, error } = await supabaseClient
        .from("categories")
        .select("*")
        .eq("is_active", true)
        .order("name");

    if (error) {
        console.error(error);
        container.textContent = "Could not load categories.";
        return;
    }

    displayCategories(data);
    loadParentCategories(data);
    loadDashboardStats();
}


function displayCategories(categories) {
    const container = document.getElementById("categories-container");

    container.innerHTML = "";

    if (!categories || categories.length === 0) {
        container.textContent = "No categories added yet.";
        return;
    }

    categories.forEach(category => {

        const parent = categories.find(
            item => Number(item.id) === Number(category.parent_id)
        );

        const item = document.createElement("div");
        item.className = "category-item";

        const name = document.createElement("strong");
        name.textContent = category.name;

        const type = document.createElement("p");
        type.textContent = parent
            ? "Subcategory of " + parent.name
            : "Main Category";

        item.append(name, type);

        if (category.image_url) {
            const image = document.createElement("img");
            image.src = category.image_url;
            image.alt = category.name;
            image.className = "category-image";
            item.appendChild(image);
        }

        const editButton = document.createElement("button");
        editButton.textContent = "Edit";
        editButton.className = "edit-button";
        editButton.addEventListener("click", () => editCategory(category));

        const deleteButton = document.createElement("button");
        deleteButton.textContent = "Delete";
        deleteButton.className = "delete-button";
        deleteButton.addEventListener("click", () => deleteCategory(category));

        item.append(editButton, deleteButton);
        container.appendChild(item);
    });
}


function loadParentCategories(categories) {
    const dropdown = document.getElementById("parent-category");

    dropdown.innerHTML = '<option value="">Main Category</option>';

    categories
        .filter(category => category.parent_id === null)
        .forEach(category => {
            const option = document.createElement("option");
            option.value = category.id;
            option.textContent = category.name;
            dropdown.appendChild(option);
        });
}


async function uploadCategoryImage(file) {
    const extension = file.name.split(".").pop().toLowerCase();

    const fileName =
        Date.now() + "-" +
        Math.random().toString(36).slice(2) +
        "." + extension;

    const filePath = "categories/" + fileName;

    const { error } = await supabaseClient.storage
        .from("store-images")
        .upload(filePath, file);

    if (error) throw error;

    const { data } = supabaseClient.storage
        .from("store-images")
        .getPublicUrl(filePath);

    return data.publicUrl;
}


const categoryForm = document.getElementById("category-form");

if (categoryForm) {
    categoryForm.addEventListener("submit", async event => {
        event.preventDefault();

        if (isAddingCategory) return;
        isAddingCategory = true;

        const message = document.getElementById("category-message");
        const submitButton = categoryForm.querySelector(
            'button[type="submit"]'
        );

        if (submitButton) submitButton.disabled = true;

        const name = document.getElementById("category-name").value.trim();
        const parentId = document.getElementById("parent-category").value;
        const imageFile = document.getElementById("category-image").files[0];

        let uploadedImageUrl = null;

        message.textContent = "Saving category...";

        try {
            if (!name) {
                throw new Error("Please enter a category name.");
            }

            if (imageFile) {
                if (imageFile.size > 5 * 1024 * 1024) {
                    throw new Error("Image must be smaller than 5 MB.");
                }

                if (!["image/jpeg", "image/png", "image/webp"].includes(imageFile.type)) {
                    throw new Error("Use JPG, PNG or WebP images only.");
                }

                uploadedImageUrl = await uploadCategoryImage(imageFile);
            }

            const { error } = await supabaseClient
                .from("categories")
                .insert({
                    name,
                    parent_id: parentId ? Number(parentId) : null,
                    image_url: uploadedImageUrl
                });

            if (error) throw error;

            message.textContent = "Category added successfully!";
            categoryForm.reset();

            await loadCategories();
            await loadProductCategories();
            await displayProductCategories();

        } catch (error) {
            console.error(error);
            message.textContent = "Error: " + error.message;

            if (uploadedImageUrl) {
                try {
                    await removeImageIfUnused(uploadedImageUrl);
                } catch (cleanupError) {
                    console.error("Image cleanup error:", cleanupError);
                }
            }
        } finally {
            isAddingCategory = false;
            if (submitButton) submitButton.disabled = false;
        }
    });
}


async function editCategory(category) {
    const newName = prompt(
        "Enter the new category name:",
        category.name
    );

    if (newName === null) return;

    if (!newName.trim()) {
        alert("Category name cannot be empty.");
        return;
    }

    const { error } = await supabaseClient
        .from("categories")
        .update({ name: newName.trim() })
        .eq("id", category.id);

    if (error) {
        alert("Could not update category: " + error.message);
        return;
    }

    alert("Category updated successfully!");

    await loadCategories();
    await loadProductCategories();
    await displayProductCategories();
}


async function deleteCategory(category) {
    if (!confirm(
        "Are you sure you want to delete '" + category.name + "'?"
    )) return;

    const { error } = await supabaseClient
        .from("categories")
        .delete()
        .eq("id", category.id);

    if (error) {
        alert("Could not delete category: " + error.message);
        return;
    }

    alert("Category deleted successfully!");

    await loadCategories();
    await loadProductCategories();
    await displayProductCategories();
}


// =====================================
// 6. PRODUCT CATEGORIES
// =====================================

async function loadProductCategories() {
    const dropdown = document.getElementById("product-category");

    if (!dropdown) return;

    const { data, error } = await supabaseClient
        .from("categories")
        .select("*")
        .eq("is_active", true)
        .not("parent_id", "is", null)
        .order("name");

    if (error) {
        console.error(error);
        dropdown.innerHTML =
            '<option value="">Could not load subcategories</option>';
        return;
    }

    dropdown.innerHTML =
        '<option value="">Select Subcategory</option>';

    if (!data || data.length === 0) {
        dropdown.innerHTML =
            '<option value="">Create a subcategory first</option>';
        return;
    }

    const { data: parents, error: parentError } =
        await supabaseClient
            .from("categories")
            .select("id, name");

    if (parentError) {
        console.error(parentError);
        return;
    }

    data.forEach(category => {
        const parent = parents.find(
            item => Number(item.id) === Number(category.parent_id)
        );

        const option = document.createElement("option");
        option.value = category.id;
        option.textContent = parent
            ? `${category.name} — ${parent.name}`
            : category.name;

        dropdown.appendChild(option);
    });
}


async function displayProductCategories() {
    const container = document.getElementById(
        "product-categories-container"
    );

    if (!container) return;

    const { data, error } = await supabaseClient
        .from("categories")
        .select("*")
        .eq("is_active", true)
        .order("name");

    if (error) {
        console.error(error);
        container.textContent = "Could not load categories.";
        return;
    }

    container.innerHTML = "";

    if (!data || data.length === 0) {
        container.textContent = "No categories available.";
        return;
    }

    const mainCategories = data.filter(
        category => category.parent_id === null
    );

    mainCategories.forEach(mainCategory => {

        const card = document.createElement("div");
        card.className = "product-category-card";

        const title = document.createElement("h3");
        title.textContent = mainCategory.name;

        const toggleButton = document.createElement("button");
        toggleButton.textContent = "View Subcategories";

        const subcategoryContainer = document.createElement("div");
        subcategoryContainer.className = "subcategory-list";
        subcategoryContainer.hidden = true;

        const subcategories = data.filter(
            category =>
                Number(category.parent_id) === Number(mainCategory.id)
        );

        if (subcategories.length === 0) {
            const emptyMessage = document.createElement("p");
            emptyMessage.textContent = "No subcategories added yet.";
            subcategoryContainer.appendChild(emptyMessage);
        }

        subcategories.forEach(subcategory => {

            const subCard = document.createElement("div");
            subCard.className = "subcategory-card";

            const subTitle = document.createElement("h4");
            subTitle.textContent = subcategory.name;

            const viewButton = document.createElement("button");
            viewButton.textContent = "View Products";

            viewButton.addEventListener("click", () => {
                selectedCategory = subcategory;

                const selectedSection = document.getElementById(
                    "selected-category-section"
                );

                if (selectedSection) selectedSection.hidden = false;

                document.getElementById(
                    "selected-category-name"
                ).textContent = subcategory.name + " Products";

                loadProducts(subcategory);
            });

            subCard.append(subTitle, viewButton);
            subcategoryContainer.appendChild(subCard);
        });

        toggleButton.addEventListener("click", () => {
            subcategoryContainer.hidden =
                !subcategoryContainer.hidden;

            toggleButton.textContent =
                subcategoryContainer.hidden
                    ? "View Subcategories"
                    : "Hide Subcategories";
        });

        card.append(title, toggleButton, subcategoryContainer);
        container.appendChild(card);
    });
}


// =====================================
// 7. PRODUCT SEARCH AND FILTERS
// =====================================

async function setupProductFilters() {
    if (window.productFiltersInitialized) return;

    const searchInput = document.getElementById(
        "admin-product-search"
    );

    const categoryFilter = document.getElementById(
        "admin-category-filter"
    );

    if (!searchInput || !categoryFilter) return;

    const { data: categories, error } = await supabaseClient
        .from("categories")
        .select("id, name, parent_id")
        .eq("is_active", true)
        .not("parent_id", "is", null)
        .order("name");

    if (error) {
        console.error("Filter categories error:", error);
        return;
    }

    categoryFilter.innerHTML =
        '<option value="">All Categories</option>';

    (categories || []).forEach(category => {
        const option = document.createElement("option");
        option.value = category.id;
        option.textContent = category.name;
        categoryFilter.appendChild(option);
    });

    async function filterProducts() {
        const searchTerm = searchInput.value.trim();
        const categoryId = categoryFilter.value;

        let query = supabaseClient
            .from("products")
            .select("*");

        if (categoryId) {
            query = query.eq("category_id", Number(categoryId));
        }

        if (searchTerm) {
            query = query.ilike("name", `%${searchTerm}%`);
        }

        const { data: products, error } = await query.order("name");

        if (error) {
            console.error("Product filter error:", error);
            return;
        }

        const container = document.getElementById(
            "product-categories-container"
        );

        container.innerHTML = "";

        if (!products || products.length === 0) {
            container.textContent = "No matching products found.";
            return;
        }

        products.forEach(product => {
            const card = document.createElement("div");
            card.className = "subcategory-card";

            if (product.image_url) {
                const image = document.createElement("img");
                image.src = product.image_url;
                image.alt = product.name;
                image.style.width = "100px";
                image.style.height = "100px";
                image.style.objectFit = "cover";
                card.appendChild(image);
            }

            const title = document.createElement("h4");
            title.textContent = product.name;

            const description = document.createElement("p");
            description.textContent = product.description || "";

            const editButton = document.createElement("button");
            editButton.textContent = "Edit";
            editButton.addEventListener("click", () => editProduct(product));

            const deleteButton = document.createElement("button");
            deleteButton.textContent = "Delete";
            deleteButton.addEventListener("click", () => deleteProduct(product));

            card.append(title, description, editButton, deleteButton);
            container.appendChild(card);
        });
    }

    searchInput.addEventListener("input", filterProducts);
    categoryFilter.addEventListener("change", filterProducts);

    window.productFiltersInitialized = true;
}


// =====================================
// 8. PRODUCT IMAGE UPLOAD
// =====================================

async function uploadProductImage(file) {
    if (!file) {
        throw new Error("Please select a product image.");
    }

    const allowedTypes = [
        "image/jpeg",
        "image/png",
        "image/webp"
    ];

    if (!allowedTypes.includes(file.type)) {
        throw new Error("Use JPG, PNG or WebP images only.");
    }

    if (file.size > 5 * 1024 * 1024) {
        throw new Error("Image must be smaller than 5 MB.");
    }

    const extension = file.name.split(".").pop().toLowerCase();

    const fileName =
        Date.now() + "-" +
        Math.random().toString(36).slice(2) +
        "." + extension;

    const filePath = "products/" + fileName;

    const { error } = await supabaseClient.storage
        .from("store-images")
        .upload(filePath, file);

    if (error) throw error;

    const { data } = supabaseClient.storage
        .from("store-images")
        .getPublicUrl(filePath);

    return data.publicUrl;
}


// =====================================
// 9. ADD PRODUCT
// =====================================

async function addProduct(event) {
    event.preventDefault();

    if (isAddingProduct) return;
    isAddingProduct = true;

    const form = document.getElementById("product-form");
    const message = document.getElementById("product-message");
    const submitButton = form.querySelector('button[type="submit"]');

    if (submitButton) submitButton.disabled = true;

    const name = document.getElementById("product-name").value.trim();
    const description = document.getElementById("product-description").value.trim();
    const categoryId = document.getElementById("product-category").value;
    const affiliateLink = document.getElementById("affiliate-link").value.trim();
    const imageFile = document.getElementById("product-image").files[0];

    let uploadedImageUrl = null;

    try {
        if (!name || !categoryId || !affiliateLink) {
            throw new Error("Please fill in all required fields.");
        }

        if (imageFile) {
            uploadedImageUrl = await uploadProductImage(imageFile);
        }

        message.textContent = "Saving product...";

        const { error } = await supabaseClient
            .from("products")
            .insert({
                name,
                description,
                category_id: Number(categoryId),
                affiliate_link: affiliateLink,
                image_url: uploadedImageUrl
            });

        if (error) throw error;

        message.textContent = "Product added successfully!";
        form.reset();

        await loadDashboardStats();
        await loadRecentProducts();

        if (
            selectedCategory &&
            Number(selectedCategory.id) === Number(categoryId)
        ) {
            await loadProducts(selectedCategory);
        }

    } catch (error) {
        console.error(error);
        message.textContent = "Error: " + error.message;

        if (uploadedImageUrl) {
            try {
                await removeImageIfUnused(uploadedImageUrl);
            } catch (cleanupError) {
                console.error("Image cleanup error:", cleanupError);
            }
        }
    } finally {
        isAddingProduct = false;
        if (submitButton) submitButton.disabled = false;
    }
}


// =====================================
// 10. LOAD PRODUCTS IN A SUBCATEGORY
// =====================================

async function loadProducts(category) {
    const container = document.getElementById("products-container");
    const searchInput = document.getElementById("product-search");

    if (!category) {
        container.textContent = "Select a category first.";
        return;
    }

    container.textContent = "Loading products...";

    const { data, error } = await supabaseClient
        .from("products")
        .select(`
            *,
            categories (
                name
            )
        `)
        .eq("category_id", category.id)
        .order("created_at", { ascending: false });

    if (error) {
        console.error(error);
        container.textContent = "Could not load products.";
        return;
    }

    if (searchInput) searchInput.value = "";

    function displayProducts(products) {
        container.innerHTML = "";

        if (!products || products.length === 0) {
            container.textContent = "No matching products found.";
            return;
        }

        products.forEach(product => {
            const card = document.createElement("div");
            card.className = "product-card";

            const image = document.createElement("img");
            image.src = product.image_url || "images/placeholder.svg";
            image.alt = product.name;
            image.className = "product-card-image";

            const name = document.createElement("h3");
            name.textContent = product.name;

            const categoryName = document.createElement("p");
            categoryName.textContent =
                product.categories?.name || "Uncategorised";

            const editButton = document.createElement("button");
            editButton.textContent = "Edit";
            editButton.className = "edit-button";
            editButton.addEventListener("click", () => editProduct(product));

            const deleteButton = document.createElement("button");
            deleteButton.textContent = "Delete";
            deleteButton.className = "delete-button";
            deleteButton.addEventListener("click", () => deleteProduct(product));

            card.append(
                image,
                name,
                categoryName,
                editButton,
                deleteButton
            );

            container.appendChild(card);
        });
    }

    displayProducts(data);

    if (searchInput) {
        searchInput.oninput = function () {
            const searchTerm = searchInput.value.toLowerCase().trim();

            const filteredProducts = data.filter(product =>
                product.name.toLowerCase().includes(searchTerm)
            );

            displayProducts(filteredProducts);
        };
    }
}


// =====================================
// 11. EDIT PRODUCT
// =====================================

async function editProduct(product) {
    if (!product || !product.id) return;

    editingProduct = product;

    const dropdown = document.getElementById(
        "edit-product-category"
    );

    dropdown.innerHTML =
        '<option value="">Loading categories...</option>';

    const { data: categories, error } = await supabaseClient
        .from("categories")
        .select("*")
        .eq("is_active", true)
        .not("parent_id", "is", null)
        .order("name");

    if (error) {
        alert("Could not load categories: " + error.message);
        return;
    }

    const { data: parents, error: parentError } =
        await supabaseClient
            .from("categories")
            .select("id, name");

    if (parentError) {
        alert("Could not load parent categories: " + parentError.message);
        return;
    }

    dropdown.innerHTML =
        '<option value="">Select Subcategory</option>';

    categories.forEach(category => {
        const parent = (parents || []).find(
            item => Number(item.id) === Number(category.parent_id)
        );

        const option = document.createElement("option");
        option.value = category.id;
        option.textContent = parent
            ? `${category.name} — ${parent.name}`
            : category.name;

        dropdown.appendChild(option);
    });

    document.getElementById("edit-product-id").value = product.id;
    document.getElementById("edit-product-name").value = product.name;
    document.getElementById("edit-product-description").value =
        product.description || "";

    dropdown.value = product.category_id;

    document.getElementById("edit-affiliate-link").value =
        product.affiliate_link || "";

    document.getElementById("edit-product-image").value = "";
    document.getElementById("edit-product-message").textContent = "";

    document.getElementById("manage-products-view").hidden = true;
    document.getElementById("add-product-view").hidden = true;

    const editView = document.getElementById("edit-product-view");

    if (editView) {
        editView.hidden = false;
    } else {
        alert(
            "The edit-product-view wrapper is missing in dashboard.html."
        );
    }
}


// =====================================
// 12. DELETE PRODUCT
// =====================================

async function deleteProduct(product) {
    if (!product || !product.id) return;

    if (!confirm(
        `Are you sure you want to delete "${product.name}"?`
    )) return;

    const { error } = await supabaseClient
        .from("products")
        .delete()
        .eq("id", product.id);

    if (error) {
        alert("Error deleting product: " + error.message);
        return;
    }

    let imageMessage = "";

    try {
        await removeImageIfUnused(
            product.image_url,
            product.id
        );

        imageMessage = product.image_url
            ? " Its image was also deleted if it was no longer in use."
            : "";
    } catch (imageError) {
        console.error(imageError);
        imageMessage =
            " The product was deleted, but its image could not be removed: " +
            imageError.message;
    }

    alert("Product deleted successfully!" + imageMessage);

    if (selectedCategory) {
        await loadProducts(selectedCategory);
    }

    await loadRecentProducts();
    await loadDashboardStats();
}


// =====================================
// 13. IMAGE STORAGE
// =====================================

async function loadStorageImages() {
    const container = document.getElementById("storage-container");

    if (!container) return;

    container.textContent = "Loading images...";

    const folders = ["categories", "products"];
    container.innerHTML = "";

    for (const folder of folders) {

        const heading = document.createElement("h2");
        heading.textContent =
            folder.charAt(0).toUpperCase() + folder.slice(1);

        container.appendChild(heading);

        const { data, error } = await supabaseClient.storage
            .from("store-images")
            .list(folder, { limit: 1000 });

        if (error) {
            const errorText = document.createElement("p");
            errorText.textContent =
                "Could not load " + folder + " images.";

            container.appendChild(errorText);
            console.error(error);
            continue;
        }

        const files = (data || []).filter(file =>
            file.name && file.name !== ".emptyFolderPlaceholder"
        );

        if (files.length === 0) {
            const emptyText = document.createElement("p");
            emptyText.textContent = "No images found.";
            container.appendChild(emptyText);
            continue;
        }

        const grid = document.createElement("div");
        grid.className = "storage-grid";

        files.forEach(file => {
            const path = folder + "/" + file.name;

            const { data: publicData } =
                supabaseClient.storage
                    .from("store-images")
                    .getPublicUrl(path);

            const card = document.createElement("div");
            card.className = "storage-card";

            const image = document.createElement("img");
            image.src = publicData.publicUrl;
            image.alt = file.name;
            image.className = "storage-image";

            const fileName = document.createElement("p");
            fileName.textContent = file.name;

            const deleteButton = document.createElement("button");
            deleteButton.textContent = "Delete Image";
            deleteButton.className = "delete-button";

            deleteButton.addEventListener("click", async () => {
                if (!confirm(
                    `Delete image "${file.name}" permanently?`
                )) return;

                const inUse = await isImageInUse(publicData.publicUrl);

                if (inUse) {
                    alert(
                        "This image is currently linked to a product or category. " +
                        "Remove or replace that image first."
                    );
                    return;
                }

                const { error: deleteError } =
                    await supabaseClient.storage
                        .from("store-images")
                        .remove([path]);

                if (deleteError) {
                    alert(
                        "Could not delete image: " + deleteError.message
                    );
                    return;
                }

                alert("Image deleted successfully!");

                await loadStorageImages();
                await loadDashboardStats();
            });

            card.append(image, fileName, deleteButton);
            grid.appendChild(card);
        });

        container.appendChild(grid);
    }
}


const loadStorageButton = document.getElementById(
    "load-storage-button"
);

if (loadStorageButton) {
    loadStorageButton.addEventListener(
        "click",
        loadStorageImages
    );
}


// =====================================
// 14. LOGOUT
// =====================================

const logoutButton = document.getElementById("logout-button");

if (logoutButton) {
    logoutButton.addEventListener("click", async () => {
        await supabaseClient.auth.signOut();
        window.location.href = "admin.html";
    });
}


// =====================================
// 15. RECENTLY ADDED PRODUCTS
// =====================================

async function loadRecentProducts() {
    const container = document.getElementById(
        "recent-products-container"
    );

    if (!container) return;

    container.textContent = "Loading products...";

    const { data, error } = await supabaseClient
        .from("products")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(5);

    if (error) {
        console.error("Recent products error:", error);
        container.textContent = "Could not load recent products.";
        return;
    }

    container.innerHTML = "";

    if (!data || data.length === 0) {
        container.textContent = "No products added yet.";
        return;
    }

    data.forEach(product => {
        const card = document.createElement("div");
        card.className = "recent-product-card";

        const image = document.createElement("img");
        image.src = product.image_url || "images/placeholder.svg";
        image.alt = product.name;

        const name = document.createElement("h3");
        name.textContent = product.name;

        const editButton = document.createElement("button");
        editButton.textContent = "Edit";
        editButton.className = "recent-edit-btn";

        editButton.addEventListener("click", () => {
            editProduct(product);
        });

        const deleteButton = document.createElement("button");
        deleteButton.textContent = "Delete";
        deleteButton.className = "recent-delete-btn";

        deleteButton.addEventListener("click", () => {
            deleteProduct(product);
        });

        card.append(
            image,
            name,
            editButton,
            deleteButton
        );

        container.appendChild(card);
    });
}


// =====================================
// 16. SAVE EDITED PRODUCT
// =====================================

async function saveEditedProduct(event) {
    event.preventDefault();

    if (isSavingProduct) return;
    isSavingProduct = true;

    const form = document.getElementById("edit-product-form");
    const message = document.getElementById("edit-product-message");
    const submitButton = form.querySelector('button[type="submit"]');

    if (submitButton) submitButton.disabled = true;

    const productId = document.getElementById("edit-product-id").value;
    const name = document.getElementById("edit-product-name").value.trim();
    const description = document.getElementById("edit-product-description").value.trim();
    const categoryId = document.getElementById("edit-product-category").value;
    const affiliateLink = document.getElementById("edit-affiliate-link").value.trim();
    const imageFile = document.getElementById("edit-product-image").files[0];

    let newImageUrl = null;

    try {
        if (!editingProduct) {
            throw new Error("No product selected for editing.");
        }

        if (!name || !categoryId || !affiliateLink) {
            throw new Error("Please fill in all required fields.");
        }

        message.textContent = "Saving changes...";

        let imageUrl = editingProduct.image_url;

        if (imageFile) {
            newImageUrl = await uploadProductImage(imageFile);
            imageUrl = newImageUrl;
        }

        const { error } = await supabaseClient
            .from("products")
            .update({
                name,
                description,
                category_id: Number(categoryId),
                affiliate_link: affiliateLink,
                image_url: imageUrl
            })
            .eq("id", productId);

        if (error) throw error;

        // Remove the old image only after the update succeeds
        if (imageFile && editingProduct.image_url) {
            try {
                await removeImageIfUnused(
                    editingProduct.image_url,
                    productId
                );
            } catch (imageError) {
                console.error(
                    "Old image could not be removed:",
                    imageError
                );
            }
        }

        message.textContent = "Product updated successfully!";

        alert("Product updated successfully!");

        form.reset();

        const editView = document.getElementById(
            "edit-product-view"
        );

        if (editView) editView.hidden = true;

        document.getElementById(
            "manage-products-view"
        ).hidden = false;

        editingProduct = null;

        if (selectedCategory) {
            await loadProducts(selectedCategory);
        }

        await loadRecentProducts();
        await loadDashboardStats();

    } catch (error) {
        console.error(error);
        message.textContent = "Error: " + error.message;

        // Remove newly uploaded image if the update failed
        if (newImageUrl) {
            try {
                await removeImageIfUnused(newImageUrl);
            } catch (cleanupError) {
                console.error(
                    "New image cleanup error:",
                    cleanupError
                );
            }
        }
    } finally {
        isSavingProduct = false;
        if (submitButton) submitButton.disabled = false;
    }
}


// =====================================
// 17. EDIT FORM CANCEL BUTTON
// =====================================

const cancelEditButton = document.getElementById(
    "cancel-edit-product"
);

if (cancelEditButton) {
    cancelEditButton.addEventListener("click", () => {
        const editView = document.getElementById(
            "edit-product-view"
        );

        if (editView) editView.hidden = true;

        document.getElementById(
            "manage-products-view"
        ).hidden = false;

        document.getElementById(
            "edit-product-form"
        ).reset();

        editingProduct = null;
    });
}


// =====================================
// 18. FORM EVENT LISTENERS
// =====================================

const productForm = document.getElementById("product-form");

if (productForm) {
    productForm.addEventListener("submit", addProduct);
}

const editProductForm = document.getElementById(
    "edit-product-form"
);

if (editProductForm) {
    editProductForm.addEventListener(
        "submit",
        saveEditedProduct
    );
}


// =====================================
// 19. START DASHBOARD
// =====================================

async function startDashboard() {
    const isAdmin = await checkAdmin();

    if (!isAdmin) return;

    await loadDashboardStats();
    await loadRecentProducts();
    await loadCategories();
    await loadProductCategories();
    await displayProductCategories();

    showSection("overview");
}

startDashboard();
