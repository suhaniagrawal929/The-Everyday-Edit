
// 1. Check whether the user is an authorised admin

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


// Remember the selected category
let selectedCategory = null;


// 2. Load categories into the Add Product dropdown

async function loadProductCategories() {
    const dropdown = document.getElementById("product-category");

    const { data, error } = await supabaseClient
        .from("categories")
        .select("*")
        .eq("is_active", true)
        .order("name");

    if (error) {
        console.error(error.message);
        dropdown.innerHTML =
            '<option value="">Could not load categories</option>';
        return;
    }

    dropdown.innerHTML =
        '<option value="">Select Category</option>';

    data.forEach(category => {
        const option = document.createElement("option");
        option.value = category.id;
        option.textContent = category.name;
        dropdown.appendChild(option);
    });
}


// 3. Display categories as clickable cards

async function displayProductCategories() {
    const container = document.getElementById(
        "product-categories-container"
    );

    const { data, error } = await supabaseClient
        .from("categories")
        .select("*")
        .eq("is_active", true)
        .order("name");

    if (error) {
        console.error(error.message);
        container.textContent = "Could not load categories.";
        return;
    }

    container.innerHTML = "";

    if (data.length === 0) {
        container.textContent = "No categories available.";
        return;
    }

    data.forEach(category => {
        const card = document.createElement("div");
        card.className = "product-category-card";

        const title = document.createElement("h3");
        title.textContent = category.name;

        const button = document.createElement("button");
        button.textContent = "View Products";

        button.addEventListener("click", () => {
            selectedCategory = category;

            document.getElementById(
                "selected-category-section"
            ).hidden = false;

            document.getElementById(
                "selected-category-name"
            ).textContent = category.name + " Products";

            loadProducts(category);
        });

        card.appendChild(title);
        card.appendChild(button);
        container.appendChild(card);
    });
}


// 4. Upload product image

async function uploadProductImage(file) {
    const fileExtension = file.name.split(".").pop().toLowerCase();

    const fileName =
        Date.now() + "-" +
        Math.random().toString(36).slice(2) +
        "." + fileExtension;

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


// 5. Add a new product

async function addProduct(event) {
    event.preventDefault();

    const message = document.getElementById("product-message");

    const name = document.getElementById("product-name").value.trim();
    const description = document.getElementById("product-description").value.trim();
    const categoryId = document.getElementById("product-category").value;
    const affiliateLink = document.getElementById("affiliate-link").value.trim();
    const imageFile = document.getElementById("product-image").files[0];

    if (!name || !categoryId || !affiliateLink) {
        message.textContent = "Please fill in all required fields.";
        return;
    }

    message.textContent = "Saving product...";

    try {
        let imageUrl = null;

        if (imageFile) {
            if (imageFile.size > 5 * 1024 * 1024) {
                throw new Error("Image must be smaller than 5 MB.");
            }

            if (!["image/jpeg", "image/png", "image/webp"].includes(imageFile.type)) {
                throw new Error("Please use JPG, PNG or WebP images only.");
            }

            imageUrl = await uploadProductImage(imageFile);
        }

        const { error } = await supabaseClient
            .from("products")
            .insert({
                name: name,
                description: description,
                category_id: Number(categoryId),
                affiliate_link: affiliateLink,
                image_url: imageUrl
            });

        if (error) throw error;

        message.textContent = "Product added successfully!";

        document.getElementById("product-form").reset();

        if (selectedCategory &&
            Number(selectedCategory.id) === Number(categoryId)) {
            await loadProducts(selectedCategory);
        }

    } catch (error) {
        console.error(error);
        message.textContent = "Error: " + error.message;
    }
}


// 6. Load products belonging to the selected category

async function loadProducts(category) {
    const container = document.getElementById("products-container");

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
        console.error("Product loading error:", error.message);
        container.textContent = "Could not load products.";
        return;
    }

    container.innerHTML = "";

    if (data.length === 0) {
        container.textContent = "No products in this category yet.";
        return;
    }

    data.forEach(product => {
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

        card.appendChild(image);
        card.appendChild(name);
        card.appendChild(categoryName);
        card.appendChild(editButton);
        card.appendChild(deleteButton);

        container.appendChild(card);
    });
}


// 7. Edit a product

async function editProduct(product) {
    const newName = prompt("Enter product name:", product.name);

    if (newName === null) return;

    if (!newName.trim()) {
        alert("Product name cannot be empty.");
        return;
    }

    const { error } = await supabaseClient
        .from("products")
        .update({
            name: newName.trim()
        })
        .eq("id", product.id);

    if (error) {
        alert("Error updating product: " + error.message);
        return;
    }

    alert("Product updated successfully!");

    if (selectedCategory) {
        await loadProducts(selectedCategory);
    }
}


// 8. Delete a product

async function deleteProduct(product) {
    const confirmDelete = confirm(
        `Are you sure you want to delete "${product.name}"?`
    );

    if (!confirmDelete) return;

    const { error } = await supabaseClient
        .from("products")
        .delete()
        .eq("id", product.id);

    if (error) {
        alert("Error deleting product: " + error.message);
        return;
    }

    alert("Product deleted successfully!");

    if (selectedCategory) {
        await loadProducts(selectedCategory);
    }
}


// 9. Connect the product form
const productForm = document.getElementById("product-form");

if (productForm) {
    productForm.addEventListener("submit", addProduct);
} else {
    console.error("Product form not found! Check its HTML ID.");
}


// 10. Connect the Add Product button
const addCategoryProductButton =
    document.getElementById("add-category-product");

if (addCategoryProductButton) {
    addCategoryProductButton.addEventListener("click", () => {

        if (!selectedCategory) return;

        document.getElementById("product-category").value =
            selectedCategory.id;

        document.getElementById("product-form").scrollIntoView({
            behavior: "smooth",
            block: "center"
        });

    });
} else {
    console.error("Add Product button not found! Check its HTML ID.");
}


// 11. Start the Products page

async function startProductsPage() {
    const isAdmin = await checkAdmin();

    if (!isAdmin) return;

    console.log("Products page is ready!");

    await loadProductCategories();
    await displayProductCategories();
}

startProductsPage();
