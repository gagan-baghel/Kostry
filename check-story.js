const mongoose = require('mongoose');

const uri = "mongodb+srv://gagan:TgKEpRMb7sqExgeM@kostry.3ttjnjh.mongodb.net/?appName=Kostry";
const slug = "mr-story-1770151900732";

const storySchema = new mongoose.Schema({
    title: String,
    slug: String,
    status: String,
    author: mongoose.Types.ObjectId
});

const Story = mongoose.model('Story', storySchema);

async function checkStory() {
    try {
        console.log("Connecting to MongoDB...");
        await mongoose.connect(uri);
        console.log("Connected. Searching for story with slug:", slug);

        const story = await Story.findOne({ slug });

        if (story) {
            console.log("Story found!");
            console.log("Title:", story.title);
            console.log("Status:", story.status);
            console.log("Author ID:", story.author);
        } else {
            console.log("Story NOT found in this database.");
        }

    } catch (err) {
        console.error("Error:", err);
    } finally {
        await mongoose.disconnect();
        console.log("Disconnected.");
    }
}

checkStory();
